import type { Label, RoomSettings, UserId } from "@repo/shared/contract";
import type {
  AnswerMsg,
  Guess,
  MatchEndMsg,
  MatchState,
  PlayerState,
  ThemeRef,
  TurnOutcome,
  TurnResultMsg,
  TurnStartMsg,
} from "../schemas/messages";
import { fuseMs } from "./fuse";
import { nextHolder } from "./turn-order";

export type MatchEvent =
  | { type: "turn_start"; msg: TurnStartMsg }
  | { type: "turn_result"; msg: TurnResultMsg }
  | { type: "match_end"; msg: MatchEndMsg };

export type MarkedGuess = {
  label: Label;
  confidence: number;
  mark: "ok" | "tombstone" | "off_category";
};

/**
 * Decides whether an incoming answer message is accepted or rejected by the host.
 * Accepts only when:
 * - turn has not already been decided
 * - message is from the current holder
 * - message matches the current turn id
 * - message confidence is at least 0.5
 * - label is in current theme classes
 * - label is not already in tombstones
 * - elapsed time is at most fuseMs + 500 ms (latency allowance)
 */
export function decideAnswer(
  state: MatchState,
  msg: AnswerMsg,
  elapsedMs: number,
  decided: boolean,
): "accept" | "reject" {
  if (decided) return "reject";
  if (msg.from !== state.holderId) return "reject";
  if (msg.turnId !== state.turnId) return "reject";
  if (msg.confidence < 0.5) return "reject";
  if (!state.theme.classes.includes(msg.label)) return "reject";
  if (state.tombstones.includes(msg.label)) return "reject";
  if (elapsedMs > fuseMs(state.settings, state.lap) + 500) return "reject";
  return "accept";
}

/**
 * Builds a TurnResultMsg from the outcome.
 * Accepted gives the holder 100 + bonus points, the tombstone, and one extra life
 * for every further multiple of regainLifeAt crossed, capped at settings.lives.
 * Burnt takes one life from the holder; the holder is in out when lives reach 0.
 * points and lives hold only changed players.
 */
export function buildTurnResult(
  state: MatchState,
  args: { outcome: TurnOutcome; from: UserId },
): TurnResultMsg {
  const holder = state.players[state.holderId];
  if (!holder) {
    throw new Error(`Holder ${state.holderId} not found in state players`);
  }

  const points: Record<UserId, number> = {};
  const lives: Record<UserId, number> = {};
  const out: UserId[] = [];

  if (args.outcome.kind === "accepted") {
    const gained = args.outcome.basePoints + args.outcome.bonus;
    const newPoints = holder.points + gained;
    points[state.holderId] = newPoints;

    let newLives = holder.lives;
    if (state.settings.regainLifeAt !== null && state.settings.regainLifeAt > 0) {
      const prevMultiples = Math.floor(holder.points / state.settings.regainLifeAt);
      const newMultiples = Math.floor(newPoints / state.settings.regainLifeAt);
      const livesGained = Math.max(0, newMultiples - prevMultiples);
      newLives = Math.min(state.settings.lives, holder.lives + livesGained);
    }
    if (newLives !== holder.lives) {
      lives[state.holderId] = newLives;
    }

    return {
      v: 1,
      from: args.from,
      matchId: state.matchId,
      turnId: state.turnId,
      holderId: state.holderId,
      outcome: args.outcome,
      tombstone: args.outcome.label,
      points,
      lives,
      out,
    };
  }

  // Burnt outcome
  const newLives = Math.max(0, holder.lives - 1);
  lives[state.holderId] = newLives;
  if (newLives === 0) {
    out.push(state.holderId);
  }

  return {
    v: 1,
    from: args.from,
    matchId: state.matchId,
    turnId: state.turnId,
    holderId: state.holderId,
    outcome: args.outcome,
    tombstone: null,
    points,
    lives,
    out,
  };
}

/**
 * Pure state reducer folding host events into MatchState.
 * - turn_start replaces the state with msg.snapshot.
 * - turn_result merges points, lives, out, and adds tombstone only when in theme.classes and not already present.
 * - match_end sets phase to "ended".
 */
export function applyEvent(state: MatchState | null, event: MatchEvent): MatchState | null {
  if (event.type === "turn_start") {
    return event.msg.snapshot;
  }
  if (state === null) {
    return null;
  }
  if (event.type === "match_end") {
    return { ...state, phase: "ended" };
  }

  const { msg } = event;
  const nextPlayers: Record<string, PlayerState> = {};
  for (const [id, player] of Object.entries(state.players)) {
    const isHolder = id === msg.holderId;
    const isOut = msg.out.includes(id) || player.out;
    const newLives = msg.lives[id] !== undefined ? msg.lives[id] : player.lives;
    const newPoints = msg.points[id] !== undefined ? msg.points[id] : player.points;
    const newAnswers =
      isHolder && msg.outcome.kind === "accepted" ? player.answers + 1 : player.answers;
    const outReason = isOut
      ? (player.outReason ?? (newLives === 0 ? ("lives" as const) : undefined))
      : undefined;

    nextPlayers[id] = {
      ...player,
      lives: newLives,
      points: newPoints,
      answers: newAnswers,
      out: isOut,
      ...(outReason !== undefined ? { outReason } : {}),
    };
  }

  let nextTombstones = state.tombstones;
  if (
    msg.tombstone !== null &&
    state.theme.classes.includes(msg.tombstone) &&
    !state.tombstones.includes(msg.tombstone)
  ) {
    nextTombstones = [...state.tombstones, msg.tombstone];
  }

  return {
    ...state,
    players: nextPlayers,
    tombstones: nextTombstones,
  };
}

/**
 * Validates whether a turn_start event is acceptable:
 * - if takeover: holder must be the current holder
 * - if new match (start or different matchId): snapshot hostId must match sender
 * - otherwise: holder must match nextHolder from receiver's state
 */
export function validateTurnStart(state: MatchState, msg: TurnStartMsg): boolean {
  if (msg.reason === "takeover") {
    return msg.holderId === state.holderId;
  }
  if (msg.reason === "start" || msg.matchId !== state.matchId) {
    return msg.snapshot.hostId === msg.from;
  }
  const living = new Set(
    Object.values(state.players)
      .filter((p) => !p.out)
      .map((p) => p.id),
  );
  if (living.size === 0) {
    return false;
  }
  try {
    const { holderId } = nextHolder(state.order, living, state.holderId);
    return msg.holderId === holderId;
  } catch {
    return false;
  }
}

/**
 * Marks top-3 guesses for viewers:
 * - "tombstone" if already in tombstones
 * - "off_category" if not in the current category theme classes
 * - "ok" otherwise
 */
export function markGuesses(top: readonly Guess[], state: MatchState): MarkedGuess[] {
  return top.map((guess) => {
    let mark: MarkedGuess["mark"] = "ok";
    if (state.tombstones.includes(guess.label)) {
      mark = "tombstone";
    } else if (!state.theme.classes.includes(guess.label)) {
      mark = "off_category";
    }
    return {
      label: guess.label,
      confidence: guess.confidence,
      mark,
    };
  });
}

/**
 * Initializes a new MatchState at the start of a match.
 */
export function startMatchState(args: {
  matchId: string;
  hostId: UserId;
  order: readonly UserId[];
  settings: RoomSettings;
  theme: ThemeRef;
  themeSeed: number;
  turnId: string;
}): MatchState {
  const players: Record<UserId, PlayerState> = {};
  for (const id of args.order) {
    players[id] = {
      id,
      lives: args.settings.lives,
      points: 0,
      answers: 0,
      out: false,
    };
  }

  return {
    matchId: args.matchId,
    settings: args.settings,
    hostId: args.hostId,
    order: [...args.order],
    players,
    lap: 0,
    turnNo: 1,
    turnId: args.turnId,
    holderId: args.order[0] ?? "",
    theme: args.theme,
    themeSeed: args.themeSeed,
    tombstones: [],
    phase: "playing",
  };
}
