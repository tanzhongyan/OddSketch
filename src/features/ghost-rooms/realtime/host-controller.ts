import type { Theme } from "~/features/daily-dig";
import { fuseMs } from "../lib/fuse";
import type { EvaluateEndResult } from "../lib/match-end";
import { evaluateEnd } from "../lib/match-end";
import { applyEvent, buildTurnResult, decideAnswer, startMatchState } from "../lib/match-state";
import { rarityBonus } from "../lib/rarity-bonus";
import { rankStandings } from "../lib/standings";
import { eligibleThemes, pickSeed, poolExhausted, themeForTurn, toThemeRef } from "../lib/themes";
import { nextHolder } from "../lib/turn-order";
import type {
  AnswerMsg,
  MatchEndMsg,
  MatchState,
  Standing,
  TurnOutcome,
  TurnResultMsg,
  TurnStartMsg,
} from "../schemas/messages";
import type { Label, RoomSettings, UserId } from "../schemas/settings";
import type { Clock } from "./clock";
import type { RoomChannel } from "./room-channel";

export async function rarityOrNull(
  read: () => Promise<number | null>,
  ms: number,
  clock: Clock,
): Promise<number | null> {
  return new Promise<number | null>((resolve) => {
    let settled = false;
    const cancelTimeout = clock.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);

    read().then(
      (val) => {
        if (!settled) {
          settled = true;
          cancelTimeout();
          resolve(val);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          cancelTimeout();
          resolve(null);
        }
      },
    );
  });
}

export interface RecordMatchInput {
  matchId: string;
  code?: string;
  standings: Standing[];
  winnerId: string;
}

export interface HostDeps {
  channel: RoomChannel;
  clock: Clock;
  random: () => number;
  newId: () => string;
  themes: readonly Theme[];
  getRarity: (label: Label) => Promise<number | null>;
  recordMatch: (
    input: RecordMatchInput,
  ) => Promise<{ recorded: boolean; credited: Record<UserId, number> }>;
  emit: (e: HostEvent) => void;
}

export type HostEvent =
  | { type: "state"; state: MatchState }
  | { type: "turn_result"; msg: TurnResultMsg }
  | { type: "match_end"; msg: MatchEndMsg }
  | { type: "recorded"; credited: Record<UserId, number> }
  | { type: "record_failed" };

export interface HostController {
  startMatch(args: {
    hostId: UserId;
    players: UserId[];
    settings: RoomSettings;
    joinedAt: Record<UserId, number>;
  }): void;
  onAnswer(msg: AnswerMsg): void;
  onPlayerOut(id: UserId): void;
  takeOver(
    state: MatchState,
    joinedAt: Record<UserId, number>,
    opts?: { hostId?: UserId; turnDecided?: boolean },
  ): void;
  returnToLobby(): void;
  retryRecord(): void;
  dispose(): void;
}

const RETRY_DELAYS = [1000, 2000, 4000] as const;

export function createHostController(deps: HostDeps): HostController {
  let state: MatchState | null = null;
  let joinedAt: Record<UserId, number> = {};
  let turnStartTime = 0;
  let decided = false;
  let disposed = false;
  let hasRecorded = false;
  let winnerId: UserId | null = null;
  let lastStandings: Standing[] | null = null;
  let attemptIndex = 0;
  let pendingTimerCancel: (() => void) | null = null;

  function clearTimer(): void {
    if (pendingTimerCancel) {
      pendingTimerCancel();
      pendingTimerCancel = null;
    }
  }

  function setTimer(cb: () => void, ms: number): void {
    clearTimer();
    pendingTimerCancel = deps.clock.setTimeout(() => {
      pendingTimerCancel = null;
      cb();
    }, ms);
  }

  async function doRecord(isRetryRecord: boolean): Promise<void> {
    if (hasRecorded || !state || winnerId === null || !lastStandings) return;
    const input: RecordMatchInput = {
      matchId: state.matchId,
      standings: lastStandings,
      winnerId,
    };

    try {
      const res = await deps.recordMatch(input);
      if (!disposed && state) {
        hasRecorded = true;
        clearTimer();
        deps.emit({ type: "recorded", credited: res.credited });
      }
    } catch {
      if (disposed || !state) return;
      if (isRetryRecord) {
        deps.emit({ type: "record_failed" });
        return;
      }
      if (attemptIndex < RETRY_DELAYS.length) {
        const delay = RETRY_DELAYS[attemptIndex];
        if (delay !== undefined) {
          attemptIndex++;
          setTimer(() => {
            void doRecord(false);
          }, delay);
        }
      } else {
        deps.emit({ type: "record_failed" });
      }
    }
  }

  function endMatch(endResult: EvaluateEndResult & { ended: true }): void {
    if (!state) return;
    clearTimer();
    decided = true;

    const matchEndPayload: Omit<MatchEndMsg, "v" | "from"> = {
      matchId: state.matchId,
      winnerId: endResult.winnerId,
      reason: endResult.reason,
      standings: endResult.standings,
    };

    deps.channel.send("match_end", matchEndPayload);

    const fullMsg: MatchEndMsg = {
      ...matchEndPayload,
      v: 1,
      from: state.hostId,
    };

    state = applyEvent(state, { type: "match_end", msg: fullMsg });
    deps.emit({ type: "match_end", msg: fullMsg });
    if (state) {
      deps.emit({ type: "state", state });
    }

    if (endResult.winnerId !== null) {
      winnerId = endResult.winnerId;
      lastStandings = endResult.standings;
      attemptIndex = 0;
      hasRecorded = false;
      void doRecord(false);
    } else {
      winnerId = null;
      lastStandings = null;
    }
  }

  function evaluateNow(): EvaluateEndResult | null {
    if (!state) return null;
    const eligible = eligibleThemes(deps.themes, state.order.length);
    const isPoolExhausted = poolExhausted(eligible, state.tombstones);
    return evaluateEnd(state, {
      joinedAt,
      poolExhausted: isPoolExhausted,
    });
  }

  function sendTurnStart(reason: TurnStartMsg["reason"], fuse: number): void {
    if (!state) return;
    const turnStartPayload: Omit<TurnStartMsg, "v" | "from"> = {
      matchId: state.matchId,
      turnId: state.turnId,
      turnNo: state.turnNo,
      lap: state.lap,
      holderId: state.holderId,
      theme: state.theme,
      fuseMs: fuse,
      reason,
      snapshot: state,
    };

    deps.channel.send("turn_start", turnStartPayload);
    deps.emit({ type: "state", state });

    turnStartTime = deps.clock.now();
    decided = false;
    setTimer(() => onFuseBurnt(), fuse + 500);
  }

  function publishResult(outcome: TurnOutcome): void {
    if (!state) return;
    const resultMsg = buildTurnResult(state, {
      outcome,
      from: state.hostId,
    });

    deps.channel.send("turn_result", resultMsg);
    state = applyEvent(state, { type: "turn_result", msg: resultMsg });
    deps.emit({ type: "turn_result", msg: resultMsg });
    if (state) {
      deps.emit({ type: "state", state });
    }

    checkEndAfterTurn();
  }

  function checkEndAfterTurn(): void {
    if (disposed || !state) return;
    const endResult = evaluateNow();
    if (!endResult) return;

    if (endResult.ended) {
      endMatch(endResult);
    } else {
      setTimer(() => {
        advanceToNextTurn("next");
      }, 3000);
    }
  }

  function advanceToNextTurn(reason: TurnStartMsg["reason"]): void {
    if (disposed || !state || state.phase !== "playing") return;
    const living = new Set(
      Object.values(state.players)
        .filter((p) => !p.out)
        .map((p) => p.id),
    );

    if (living.size === 0) {
      const endResult = evaluateEnd(state, {
        joinedAt,
        poolExhausted: false,
      });
      if (endResult.ended) {
        endMatch(endResult);
      }
      return;
    }

    const { holderId, wrapped } = nextHolder(state.order, living, state.holderId);
    const nextLap = wrapped ? state.lap + 1 : state.lap;
    const nextTurnNo = state.turnNo + 1;

    const nextTheme = themeForTurn({
      settings: state.settings,
      seed: state.themeSeed,
      turnNo: nextTurnNo,
      themes: deps.themes,
      playerCount: state.order.length,
      previousId: state.theme.id,
      tombstones: state.tombstones,
    });

    if (!nextTheme) {
      const standings = rankStandings(Object.values(state.players), joinedAt);
      const topWinner = standings[0];
      endMatch({
        ended: true,
        reason: "pool_exhausted",
        winnerId: topWinner ? topWinner.id : null,
        standings,
      });
      return;
    }

    const turnId = deps.newId();
    const fuse = fuseMs(state.settings, nextLap);

    state = {
      ...state,
      turnId,
      turnNo: nextTurnNo,
      lap: nextLap,
      holderId,
      theme: toThemeRef(nextTheme),
      phase: "playing",
    };

    sendTurnStart(reason, fuse);
  }

  function onFuseBurnt(): void {
    if (disposed || !state || state.phase !== "playing" || decided) return;
    decided = true;
    clearTimer();
    publishResult({ kind: "burnt" });
  }

  function onAnswer(msg: AnswerMsg): void {
    if (disposed || !state || state.phase !== "playing") return;
    const elapsedMs = deps.clock.now() - turnStartTime;
    const decision = decideAnswer(state, msg, elapsedMs, decided);
    if (decision === "reject") return;

    decided = true;
    clearTimer();
    const currentTurnId = state.turnId;

    void (async () => {
      let share: number | null = null;
      try {
        share = await rarityOrNull(() => deps.getRarity(msg.label), 1000, deps.clock);
      } catch {
        share = null;
      }

      if (disposed || !state || state.turnId !== currentTurnId || state.phase !== "playing") {
        return;
      }

      const bonus = rarityBonus(share);
      publishResult({
        kind: "accepted",
        label: msg.label,
        confidence: msg.confidence,
        basePoints: 100,
        bonus,
      });
    })();
  }

  function startMatch(args: {
    hostId: UserId;
    players: UserId[];
    settings: RoomSettings;
    joinedAt: Record<UserId, number>;
  }): void {
    clearTimer();
    hasRecorded = false;
    winnerId = null;
    lastStandings = null;
    attemptIndex = 0;
    joinedAt = { ...args.joinedAt };

    const order = [...args.players].sort(
      (a, b) => (joinedAt[a] ?? 0) - (joinedAt[b] ?? 0) || a.localeCompare(b),
    );

    const themeSeed = pickSeed(deps.random);
    const initialTheme = themeForTurn({
      settings: args.settings,
      seed: themeSeed,
      turnNo: 1,
      themes: deps.themes,
      playerCount: order.length,
      previousId: null,
      tombstones: [],
    });

    if (!initialTheme) {
      throw new Error("No eligible theme found for match start");
    }

    const matchId = deps.newId();
    const turnId = deps.newId();

    state = startMatchState({
      matchId,
      hostId: args.hostId,
      order,
      settings: args.settings,
      theme: toThemeRef(initialTheme),
      themeSeed,
      turnId,
    });

    const fuse = fuseMs(args.settings, 0);
    sendTurnStart("start", fuse);
  }

  function onPlayerOut(id: UserId): void {
    if (disposed || !state || state.phase !== "playing") return;
    const player = state.players[id];
    if (!player || player.out) return;

    state = {
      ...state,
      players: {
        ...state.players,
        [id]: {
          ...player,
          out: true,
          outReason: "left",
        },
      },
    };

    deps.emit({ type: "state", state });

    const endResult = evaluateNow();
    if (endResult?.ended) {
      endMatch(endResult);
    }
  }

  function takeOver(
    incomingState: MatchState,
    incomingJoinedAt: Record<UserId, number>,
    opts?: { hostId?: UserId; turnDecided?: boolean },
  ): void {
    clearTimer();
    state = opts?.hostId ? { ...incomingState, hostId: opts.hostId } : incomingState;
    joinedAt = { ...incomingJoinedAt };
    hasRecorded = false;
    attemptIndex = 0;

    const end = evaluateNow();
    if (end?.ended) {
      if (state.phase === "ended") {
        winnerId = end.winnerId;
        lastStandings = end.standings;
        return;
      }
      endMatch(end);
      return;
    }

    if (opts?.turnDecided) {
      advanceToNextTurn("takeover");
      return;
    }

    const turnId = deps.newId();
    const fuse = fuseMs(state.settings, state.lap);

    state = {
      ...state,
      turnId,
      phase: "playing",
    };

    sendTurnStart("takeover", fuse);
  }

  function returnToLobby(): void {
    clearTimer();
    state = null;
    decided = false;
    hasRecorded = false;
    winnerId = null;
    lastStandings = null;
  }

  function retryRecord(): void {
    if (disposed || !state || hasRecorded || state.phase !== "ended") return;
    if (winnerId === null || !lastStandings) {
      const end = evaluateEnd(state, {
        joinedAt,
        poolExhausted: false,
      });
      if (!end.ended || end.winnerId === null) return;
      winnerId = end.winnerId;
      lastStandings = end.standings;
    }
    void doRecord(true);
  }

  function dispose(): void {
    disposed = true;
    clearTimer();
  }

  deps.channel.on("answer", onAnswer);

  return {
    startMatch,
    onAnswer,
    onPlayerOut,
    takeOver,
    returnToLobby,
    retryRecord,
    dispose,
  };
}
