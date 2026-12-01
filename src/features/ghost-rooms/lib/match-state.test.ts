import { defaultSettings, type UserId } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { AnswerMsg, MatchState, ThemeRef, TurnStartMsg } from "../schemas/messages";
import { hostEventsArb, SAMPLE_THEMES } from "../testing/arbitraries";
import { fuseMs } from "./fuse";
import {
  applyEvent,
  buildTurnResult,
  decideAnswer,
  markGuesses,
  startMatchState,
  validateTurnStart,
} from "./match-state";
import { nextHolder } from "./turn-order";

describe("match-state", () => {
  const theme: ThemeRef = {
    id: "animals",
    prompt: "Draw an animal",
    classes: ["cat", "dog", "owl", "bat", "hat"],
  };

  const settings = {
    ...defaultSettings(),
    lives: 2,
    regainLifeAt: 300,
    startFuseS: 15,
    fuseShrinkS: 1,
  };

  function createFixtureState(): MatchState {
    return {
      matchId: "match-1",
      settings,
      hostId: "p1",
      order: ["p1", "p2", "p3"],
      players: {
        p1: { id: "p1", lives: 2, points: 0, answers: 0, out: false },
        p2: { id: "p2", lives: 2, points: 0, answers: 0, out: false },
        p3: { id: "p3", lives: 2, points: 0, answers: 0, out: false },
      },
      lap: 0,
      turnNo: 1,
      turnId: "turn-1",
      holderId: "p1",
      theme,
      themeSeed: 42,
      tombstones: [],
      phase: "playing",
    };
  }

  function ans(label: string, confidence: number): AnswerMsg {
    return {
      v: 1,
      from: "p1",
      matchId: "match-1",
      turnId: "turn-1",
      label,
      confidence,
    };
  }

  const s = createFixtureState();

  it("accepts a valid answer at any confidence", () => {
    expect(decideAnswer(s, ans("cat", 0.5), 1000, false)).toBe("accept");
    expect(decideAnswer(s, ans("cat", 0.01), 1000, false)).toBe("accept");
  });

  it.each([
    ["off-theme label", ans("tree", 0.9), 1000, false],
    ["not the holder", { ...ans("cat", 0.9), from: "p3" }, 1000, false],
    ["old turn id", { ...ans("cat", 0.9), turnId: "old" }, 1000, false],
    ["already decided", ans("cat", 0.9), 1000, true],
  ])("rejects %s", (_desc, message, elapsed, decided) => {
    expect(decideAnswer(s, message, elapsed, decided)).toBe("reject");
  });

  it("rejects a tombstoned label", () => {
    const stateWithTombstone: MatchState = {
      ...s,
      tombstones: ["cat"],
    };
    expect(decideAnswer(stateWithTombstone, ans("cat", 0.9), 1000, false)).toBe("reject");
  });

  it("accepts at fuseMs + 500 and rejects at fuseMs + 501", () => {
    const fuse = fuseMs(s.settings, s.lap);
    expect(decideAnswer(s, ans("cat", 0.9), fuse + 500, false)).toBe("accept");
    expect(decideAnswer(s, ans("cat", 0.9), fuse + 501, false)).toBe("reject");
  });

  it("an accepted turn adds 100 plus the bonus and one tombstone", () => {
    const result = buildTurnResult(s, {
      outcome: {
        kind: "accepted",
        label: "cat",
        confidence: 0.9,
        basePoints: 100,
        bonus: 50,
      },
      from: "p1",
    });
    expect(result.outcome.kind).toBe("accepted");
    expect(result.points).toEqual({ p1: 150 });
    expect(result.tombstone).toBe("cat");

    const next = applyEvent(s, { type: "turn_result", msg: result });
    expect(next).not.toBeNull();
    if (!next) return;
    expect(next.players.p1?.points).toBe(150);
    expect(next.players.p1?.answers).toBe(1);
    expect(next.tombstones).toEqual(["cat"]);
  });

  it("a burnt turn takes one life and puts the holder in out at 0 lives", () => {
    const stateOneLife: MatchState = {
      ...s,
      players: {
        ...s.players,
        p1: { id: "p1", lives: 1, points: 0, answers: 0, out: false },
      },
    };
    const result = buildTurnResult(stateOneLife, {
      outcome: { kind: "burnt" },
      from: "p1",
    });
    expect(result.outcome.kind).toBe("burnt");
    expect(result.lives).toEqual({ p1: 0 });
    expect(result.out).toEqual(["p1"]);

    const next = applyEvent(stateOneLife, { type: "turn_result", msg: result });
    expect(next).not.toBeNull();
    if (!next) return;
    expect(next.players.p1?.lives).toBe(0);
    expect(next.players.p1?.out).toBe(true);
    expect(next.players.p1?.outReason).toBe("lives");
  });

  it("points crossing 300 give one life, capped at settings.lives", () => {
    const state280: MatchState = {
      ...s,
      players: {
        ...s.players,
        p1: { id: "p1", lives: 1, points: 280, answers: 2, out: false },
      },
    };
    const res1 = buildTurnResult(state280, {
      outcome: {
        kind: "accepted",
        label: "cat",
        confidence: 0.9,
        basePoints: 100,
        bonus: 0,
      },
      from: "p1",
    });
    expect(res1.lives).toEqual({ p1: 2 });
    expect(res1.points).toEqual({ p1: 380 });

    const stateAtMax: MatchState = {
      ...s,
      players: {
        ...s.players,
        p1: { id: "p1", lives: 2, points: 280, answers: 2, out: false },
      },
    };
    const resMax = buildTurnResult(stateAtMax, {
      outcome: {
        kind: "accepted",
        label: "cat",
        confidence: 0.9,
        basePoints: 100,
        bonus: 0,
      },
      from: "p1",
    });
    expect(resMax.lives).toEqual({});
  });

  it("regainLifeAt null never gives a life", () => {
    const stateNoRegain: MatchState = {
      ...s,
      settings: { ...s.settings, regainLifeAt: null },
      players: {
        ...s.players,
        p1: { id: "p1", lives: 1, points: 280, answers: 2, out: false },
      },
    };
    const res = buildTurnResult(stateNoRegain, {
      outcome: {
        kind: "accepted",
        label: "cat",
        confidence: 0.9,
        basePoints: 100,
        bonus: 0,
      },
      from: "p1",
    });
    expect(res.lives).toEqual({});
  });

  it("applyEvent ignores a tombstone that is already present or not in the theme", () => {
    const stateWithCat: MatchState = {
      ...s,
      tombstones: ["cat"],
    };
    const duplicateRes = buildTurnResult(stateWithCat, {
      outcome: {
        kind: "accepted",
        label: "cat",
        confidence: 0.9,
        basePoints: 100,
        bonus: 0,
      },
      from: "p1",
    });
    const afterDup = applyEvent(stateWithCat, { type: "turn_result", msg: duplicateRes });
    expect(afterDup?.tombstones).toEqual(["cat"]);

    const offThemeRes = {
      ...duplicateRes,
      tombstone: "tree",
    };
    const afterOffTheme = applyEvent(stateWithCat, { type: "turn_result", msg: offThemeRes });
    expect(afterOffTheme?.tombstones).toEqual(["cat"]);
  });

  it("turn_start replaces the state with the snapshot", () => {
    const snapshot: MatchState = {
      ...s,
      turnNo: 2,
      holderId: "p2",
    };
    const startMsg: TurnStartMsg = {
      v: 1,
      from: "p1",
      matchId: "match-1",
      turnId: "turn-2",
      turnNo: 2,
      lap: 0,
      holderId: "p2",
      theme,
      fuseMs: 15000,
      reason: "next",
      snapshot,
    };
    const next = applyEvent(s, { type: "turn_start", msg: startMsg });
    expect(next).toEqual(snapshot);
  });

  it("validateTurnStart rejects a holder that is not the next living player and accepts a takeover for the same holder", () => {
    const invalidNext: TurnStartMsg = {
      v: 1,
      from: "p1",
      matchId: "match-1",
      turnId: "turn-2",
      turnNo: 2,
      lap: 0,
      holderId: "p3",
      theme,
      fuseMs: 15000,
      reason: "next",
      snapshot: { ...s, turnNo: 2, holderId: "p3" },
    };
    expect(validateTurnStart(s, invalidNext)).toBe(false);

    const validNext: TurnStartMsg = {
      ...invalidNext,
      holderId: "p2",
      snapshot: { ...s, turnNo: 2, holderId: "p2" },
    };
    expect(validateTurnStart(s, validNext)).toBe(true);

    const validTakeover: TurnStartMsg = {
      v: 1,
      from: "p2",
      matchId: "match-1",
      turnId: "turn-1-takeover",
      turnNo: 1,
      lap: 0,
      holderId: "p1",
      theme,
      fuseMs: 15000,
      reason: "takeover",
      snapshot: { ...s, hostId: "p2" },
    };
    expect(validateTurnStart(s, validTakeover)).toBe(true);

    const invalidTakeover: TurnStartMsg = {
      ...validTakeover,
      holderId: "p3",
    };
    expect(validateTurnStart(s, invalidTakeover)).toBe(false);

    // New match start
    const newMatchStart: TurnStartMsg = {
      v: 1,
      from: "p1",
      matchId: "match-brand-new",
      turnId: "turn-1",
      turnNo: 1,
      lap: 0,
      holderId: "p1",
      theme,
      fuseMs: 15000,
      reason: "start",
      snapshot: { ...s, matchId: "match-brand-new", hostId: "p1" },
    };
    expect(validateTurnStart(s, newMatchStart)).toBe(true);
  });

  it("markGuesses marks tombstoned and off-category labels", () => {
    const state: MatchState = {
      ...s,
      tombstones: ["cat"],
    };
    const guesses = [
      { label: "dog", confidence: 0.9 },
      { label: "cat", confidence: 0.8 },
      { label: "galaxy", confidence: 0.3 },
    ];
    const marked = markGuesses(guesses, state);
    expect(marked).toEqual([
      { label: "dog", confidence: 0.9, mark: "ok" },
      { label: "cat", confidence: 0.8, mark: "tombstone" },
      { label: "galaxy", confidence: 0.3, mark: "off_category" },
    ]);
  });

  it("startMatchState initializes state according to settings and players", () => {
    const started = startMatchState({
      matchId: "m1",
      hostId: "p1",
      order: ["p1", "p2"],
      settings,
      theme,
      themeSeed: 123,
      turnId: "t1",
    });
    expect(started.matchId).toBe("m1");
    expect(started.hostId).toBe("p1");
    expect(started.holderId).toBe("p1");
    expect(started.lap).toBe(0);
    expect(started.turnNo).toBe(1);
    expect(started.turnId).toBe("t1");
    expect(started.tombstones).toEqual([]);
    expect(started.phase).toBe("playing");
    expect(started.players.p1).toEqual({
      id: "p1",
      lives: settings.lives,
      points: 0,
      answers: 0,
      out: false,
    });
    expect(started.players.p2).toEqual({
      id: "p2",
      lives: settings.lives,
      points: 0,
      answers: 0,
      out: false,
    });
  });

  it("P1 no repeat answer in a match", () => {
    const allLabels = [
      ...(SAMPLE_THEMES[0]?.classes ?? []),
      ...(SAMPLE_THEMES[1]?.classes ?? []),
      ...(SAMPLE_THEMES[2]?.classes ?? []),
      "tree",
      "galaxy",
      "computer",
    ];

    fc.assert(
      fc.property(
        fc.record({
          playerCount: fc.integer({ min: 2, max: 8 }),
          lives: fc.integer({ min: 1, max: 5 }),
          regainLifeAt: fc.constantFrom(null, 300, 500),
          seed: fc.integer({ min: 1, max: 10000 }),
          answers: fc.array(
            fc.record({
              label: fc.constantFrom(...allLabels),
              confidence: fc.float({ min: 0, max: 1, noNaN: true }),
              fromChoice: fc.constantFrom("holder", "other", "unknown"),
              turnIdChoice: fc.constantFrom("current", "old"),
              elapsedMs: fc.integer({ min: 0, max: 20000 }),
              nextThemeIdx: fc.integer({ min: 0, max: SAMPLE_THEMES.length - 1 }),
            }),
            { minLength: 1, maxLength: 60 },
          ),
        }),
        ({ playerCount, lives, regainLifeAt, seed, answers }) => {
          const players: UserId[] = Array.from({ length: playerCount }, (_, i) => `p${i + 1}`);
          const hostId = players[0] ?? "p1";
          const matchSettings = {
            ...defaultSettings(),
            lives,
            regainLifeAt,
            maxPlayers: 8,
          };

          let state = startMatchState({
            matchId: "match-p1",
            hostId,
            order: players,
            settings: matchSettings,
            theme: SAMPLE_THEMES[0] ?? theme,
            themeSeed: seed,
            turnId: "turn-1",
          });

          const acceptedRecords: { label: string; themeClasses: readonly string[] }[] = [];
          let turnDecided = false;

          for (const a of answers) {
            if (state.phase === "ended") break;

            const from =
              a.fromChoice === "holder"
                ? state.holderId
                : a.fromChoice === "other"
                  ? (players.find((id) => id !== state.holderId) ?? "p_other")
                  : "p_unknown";
            const turnId = a.turnIdChoice === "current" ? state.turnId : "old-turn";
            const msg: AnswerMsg = {
              v: 1,
              from,
              matchId: state.matchId,
              turnId,
              label: a.label,
              confidence: a.confidence,
            };

            const decision = decideAnswer(state, msg, a.elapsedMs, turnDecided);

            if (decision === "accept") {
              turnDecided = true;
              expect(state.tombstones).not.toContain(a.label);
              expect(state.theme.classes).toContain(a.label);
              acceptedRecords.push({ label: a.label, themeClasses: state.theme.classes });

              const turnRes = buildTurnResult(state, {
                outcome: {
                  kind: "accepted",
                  label: a.label,
                  confidence: a.confidence,
                  basePoints: 100,
                  bonus: 0,
                },
                from: hostId,
              });
              const next = applyEvent(state, { type: "turn_result", msg: turnRes });
              if (!next) break;
              state = next;

              // Check uniqueness immediately
              expect(new Set(state.tombstones).size).toBe(state.tombstones.length);
              expect(state.tombstones).toContain(a.label);

              // Advance to next turn
              const living = new Set(
                Object.values(state.players)
                  .filter((p) => !p.out)
                  .map((p) => p.id),
              );
              if (living.size <= 1) {
                state = { ...state, phase: "ended" };
                break;
              }
              const nextH = nextHolder(state.order, living, state.holderId);
              const nextLap = nextH.wrapped ? state.lap + 1 : state.lap;
              const nextTurnNo = state.turnNo + 1;
              const nextTurnId = `turn-${nextTurnNo}`;
              state = {
                ...state,
                lap: nextLap,
                turnNo: nextTurnNo,
                turnId: nextTurnId,
                holderId: nextH.holderId,
                theme: SAMPLE_THEMES[a.nextThemeIdx] ?? state.theme,
              };
              turnDecided = false;
            } else if (a.elapsedMs > fuseMs(state.settings, state.lap) + 500 && !turnDecided) {
              // Timeout burnt
              turnDecided = true;
              const burntRes = buildTurnResult(state, {
                outcome: { kind: "burnt" },
                from: hostId,
              });
              const next = applyEvent(state, { type: "turn_result", msg: burntRes });
              if (!next) break;
              state = next;

              const living = new Set(
                Object.values(state.players)
                  .filter((p) => !p.out)
                  .map((p) => p.id),
              );
              if (living.size <= 1) {
                state = { ...state, phase: "ended" };
                break;
              }
              const nextH = nextHolder(state.order, living, state.holderId);
              const nextLap = nextH.wrapped ? state.lap + 1 : state.lap;
              const nextTurnNo = state.turnNo + 1;
              const nextTurnId = `turn-${nextTurnNo}`;
              state = {
                ...state,
                lap: nextLap,
                turnNo: nextTurnNo,
                turnId: nextTurnId,
                holderId: nextH.holderId,
                theme: SAMPLE_THEMES[a.nextThemeIdx] ?? state.theme,
              };
              turnDecided = false;
            }
          }

          // Invariant 1: tombstones has no duplicates
          expect(new Set(state.tombstones).size).toBe(state.tombstones.length);

          // Invariant 2: every tombstone was in the theme of the turn it was accepted in
          for (const record of acceptedRecords) {
            expect(record.themeClasses).toContain(record.label);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("P7 state converges", () => {
    fc.assert(
      fc.property(hostEventsArb, fc.nat(), (events, rawSplit) => {
        let client1State: MatchState | null = null;
        for (const ev of events) {
          client1State = applyEvent(client1State, ev);
        }

        const turnStartIndices: number[] = [];
        for (let i = 0; i < events.length; i++) {
          const ev = events[i];
          if (ev && ev.type === "turn_start") {
            turnStartIndices.push(i);
          }
        }

        expect(turnStartIndices.length).toBeGreaterThan(0);
        const splitIndex = rawSplit % events.length;
        const afterSplit = turnStartIndices.filter((idx) => idx >= splitIndex);
        const chosenIdx =
          afterSplit.length > 0
            ? (afterSplit[0] as number)
            : (turnStartIndices[turnStartIndices.length - 1] as number);

        const startEv = events[chosenIdx];
        if (startEv?.type !== "turn_start") {
          throw new Error("expected turn_start event");
        }
        let client2State: MatchState | null = startEv.msg.snapshot;

        for (let i = chosenIdx + 1; i < events.length; i++) {
          const ev = events[i];
          if (ev) {
            client2State = applyEvent(client2State, ev);
          }
        }

        expect(client1State).toEqual(client2State);
      }),
      { numRuns: 100 },
    );
  });
});
