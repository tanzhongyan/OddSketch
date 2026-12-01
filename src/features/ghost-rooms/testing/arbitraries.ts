import { defaultSettings, type RoomSettings, type UserId } from "@repo/shared/contract";
import fc from "fast-check";
import { fuseMs } from "../lib/fuse";
import { evaluateEnd } from "../lib/match-end";
import { applyEvent, buildTurnResult, type MatchEvent, startMatchState } from "../lib/match-state";
import { nextHolder } from "../lib/turn-order";
import type { ThemeRef, TurnResultMsg, TurnStartMsg } from "../schemas/messages";

export const SAMPLE_THEMES: readonly ThemeRef[] = [
  {
    id: "theme-animals",
    prompt: "Draw an animal",
    classes: ["cat", "dog", "owl", "bat", "hat", "frog", "bear", "cow"],
  },
  {
    id: "theme-food",
    prompt: "Draw a food",
    classes: ["pizza", "apple", "bread", "cake", "cookie", "donut", "ice_cream"],
  },
  {
    id: "theme-shapes",
    prompt: "Draw a shape",
    classes: ["circle", "square", "triangle", "star", "diamond", "hexagon"],
  },
];

/**
 * Arbitrary generating valid host event sequences (2 to 8 players, up to 30 turns).
 * Reused by P7 convergence test and room session tests.
 */
export const hostEventsArb: fc.Arbitrary<MatchEvent[]> = fc
  .record({
    playerCount: fc.integer({ min: 2, max: 8 }),
    lives: fc.integer({ min: 1, max: 5 }),
    turnCount: fc.integer({ min: 1, max: 30 }),
    seed: fc.integer({ min: 1, max: 100000 }),
    turnChoices: fc.array(
      fc.record({
        kind: fc.constantFrom("accepted", "burnt"),
        bonus: fc.integer({ min: 0, max: 200 }),
        themeIdx: fc.integer({ min: 0, max: SAMPLE_THEMES.length - 1 }),
      }),
      { minLength: 30, maxLength: 30 },
    ),
  })
  .map(({ playerCount, lives, turnCount, seed, turnChoices }) => {
    const players: UserId[] = Array.from({ length: playerCount }, (_, i) => `p${i + 1}`);
    const hostId = players[0] ?? "p1";
    const joinedAt: Record<UserId, number> = {};
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p) joinedAt[p] = (i + 1) * 1000;
    }

    const settings: RoomSettings = {
      ...defaultSettings(),
      lives,
      maxPlayers: 8,
    };

    let currentTheme = SAMPLE_THEMES[0] ?? {
      id: "default",
      prompt: "default",
      classes: ["cat", "dog", "owl", "bat", "hat"],
    };

    let state = startMatchState({
      matchId: "match-arb",
      hostId,
      order: players,
      settings,
      theme: currentTheme,
      themeSeed: seed,
      turnId: "turn-1",
    });

    const events: MatchEvent[] = [];
    const firstTurnStart: TurnStartMsg = {
      v: 1,
      from: hostId,
      matchId: state.matchId,
      turnId: state.turnId,
      turnNo: state.turnNo,
      lap: state.lap,
      holderId: state.holderId,
      theme: state.theme,
      fuseMs: fuseMs(state.settings, state.lap),
      reason: "start",
      snapshot: state,
    };
    events.push({ type: "turn_start", msg: firstTurnStart });

    for (let t = 0; t < turnCount; t++) {
      const choice = turnChoices[t] ?? { kind: "burnt" as const, bonus: 0, themeIdx: 0 };
      const unusedClasses = state.theme.classes.filter((c) => !state.tombstones.includes(c));

      let turnResultMsg: TurnResultMsg;
      if (choice.kind === "accepted" && unusedClasses.length > 0) {
        const label = unusedClasses[0] ?? "cat";
        turnResultMsg = buildTurnResult(state, {
          outcome: {
            kind: "accepted",
            label,
            confidence: 0.9,
            basePoints: 100,
            bonus: choice.bonus,
          },
          from: hostId,
        });
      } else {
        turnResultMsg = buildTurnResult(state, {
          outcome: { kind: "burnt" },
          from: hostId,
        });
      }

      events.push({ type: "turn_result", msg: turnResultMsg });
      const nextState = applyEvent(state, { type: "turn_result", msg: turnResultMsg });
      if (!nextState) break;
      state = nextState;

      const endRes = evaluateEnd(state, { joinedAt, poolExhausted: false });
      if (endRes.ended) {
        const matchEndMsg = {
          v: 1 as const,
          from: hostId,
          matchId: state.matchId,
          winnerId: endRes.winnerId,
          reason: endRes.reason,
          standings: endRes.standings,
        };
        events.push({ type: "match_end", msg: matchEndMsg });
        const finalState = applyEvent(state, { type: "match_end", msg: matchEndMsg });
        if (finalState) state = finalState;
        break;
      }

      if (t + 1 < turnCount) {
        const living = new Set(
          Object.values(state.players)
            .filter((p) => !p.out)
            .map((p) => p.id),
        );
        if (living.size === 0) break;

        const next = nextHolder(state.order, living, state.holderId);
        const nextLap = next.wrapped ? state.lap + 1 : state.lap;
        const nextTurnNo = state.turnNo + 1;
        const nextTurnId = `turn-${nextTurnNo}`;
        currentTheme = SAMPLE_THEMES[choice.themeIdx] ?? currentTheme;

        state = {
          ...state,
          lap: nextLap,
          turnNo: nextTurnNo,
          turnId: nextTurnId,
          holderId: next.holderId,
          theme: currentTheme,
        };

        const turnStartMsg: TurnStartMsg = {
          v: 1,
          from: hostId,
          matchId: state.matchId,
          turnId: nextTurnId,
          turnNo: nextTurnNo,
          lap: nextLap,
          holderId: next.holderId,
          theme: currentTheme,
          fuseMs: fuseMs(state.settings, nextLap),
          reason: "next",
          snapshot: state,
        };
        events.push({ type: "turn_start", msg: turnStartMsg });
      }
    }

    return events;
  });
