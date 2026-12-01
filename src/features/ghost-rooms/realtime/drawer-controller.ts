import type { UserId } from "@repo/shared/contract";
import type { CanvasOp, Drawing } from "~/features/canvas-engine";
import { createRateGate, GATES } from "../lib/throttle";
import type { Guess, MatchState, Payload } from "../schemas/messages";
import type { Clock } from "./clock";
import type { RoomChannel } from "./room-channel";

export const MAX_PENDING_OPS = 100;

export interface DrawerDeps {
  channel: RoomChannel;
  clock: Clock;
  selfId: UserId;
  recognize: () => Promise<Guess[]>;
  getState: () => MatchState | null;
  getDrawing: () => Drawing;
  getTurnStartedAt?: (turnId: string) => number | null;
}

export interface DrawerController {
  onOp(op: CanvasOp): void;
  tick(): Promise<void>;
  onSyncRequest(requestId: string): void;
  stop(): void;
}

export function createDrawerController(deps: DrawerDeps): DrawerController {
  const strokeGate = createRateGate(GATES.stroke, deps.clock.now);
  const guessesGate = createRateGate(GATES.guesses, deps.clock.now);

  let currentTurnId = deps.getState()?.turnId ?? null;
  let turnStartTime = deps.clock.now();
  let nextSeq = 0;
  let pendingOps: CanvasOp[] = [];
  let strokeTimerCancel: (() => void) | null = null;
  let hasAnswered = false;
  let consecutiveLabel: string | null = null;
  let consecutiveCount = 0;

  function syncTurn(state: MatchState): void {
    if (state.turnId !== currentTurnId) {
      currentTurnId = state.turnId;
      turnStartTime = deps.clock.now();
      nextSeq = 0;
      pendingOps = [];
      if (strokeTimerCancel) {
        strokeTimerCancel();
        strokeTimerCancel = null;
      }
      hasAnswered = false;
      consecutiveLabel = null;
      consecutiveCount = 0;
    }
  }

  function scheduleFlush(): void {
    if (strokeTimerCancel === null) {
      const delay = strokeGate.msUntilReady();
      strokeTimerCancel = deps.clock.setTimeout(flushOps, delay);
    }
  }

  function flushOps(): void {
    strokeTimerCancel = null;
    if (pendingOps.length === 0) return;
    if (strokeGate.tryPass()) {
      const nextOp = pendingOps.shift();
      if (nextOp) {
        const state = deps.getState();
        if (state) {
          syncTurn(state);
          deps.channel.send("stroke", {
            matchId: state.matchId,
            turnId: state.turnId,
            op: nextOp as Payload<"stroke">["op"],
          });
          nextSeq = nextOp.seq + 1;
        }
      }
    }
    if (pendingOps.length > 0) {
      scheduleFlush();
    }
  }

  return {
    onOp(op: CanvasOp): void {
      const state = deps.getState();
      if (!state) return;
      syncTurn(state);

      if (pendingOps.length === 0 && strokeGate.tryPass()) {
        deps.channel.send("stroke", {
          matchId: state.matchId,
          turnId: state.turnId,
          op: op as Payload<"stroke">["op"],
        });
        nextSeq = op.seq + 1;
      } else {
        if (pendingOps.length >= MAX_PENDING_OPS) {
          pendingOps = [op];
        } else {
          pendingOps.push(op);
        }
        scheduleFlush();
      }
    },

    async tick(): Promise<void> {
      const state = deps.getState();
      if (!state) return;
      syncTurn(state);

      const guesses = await deps.recognize();

      if (guessesGate.tryPass()) {
        const top = guesses.slice(0, 3);
        deps.channel.send("guesses", {
          matchId: state.matchId,
          turnId: state.turnId,
          top,
        });
      }

      if (hasAnswered) {
        return;
      }

      const top1 = guesses[0];
      const isValid =
        top1 !== undefined &&
        top1.confidence >= 0.5 &&
        state.theme.classes.includes(top1.label) &&
        !state.tombstones.includes(top1.label);

      if (isValid) {
        if (consecutiveLabel === top1.label) {
          consecutiveCount += 1;
        } else {
          consecutiveLabel = top1.label;
          consecutiveCount = 1;
        }

        if (consecutiveCount >= 2) {
          hasAnswered = true;
          deps.channel.send("answer", {
            matchId: state.matchId,
            turnId: state.turnId,
            label: top1.label,
            confidence: top1.confidence,
          });
        }
      } else {
        consecutiveLabel = null;
        consecutiveCount = 0;
      }
    },

    onSyncRequest(requestId: string): void {
      const state = deps.getState();
      if (!state) return;
      syncTurn(state);

      const startedAt = deps.getTurnStartedAt?.(state.turnId) ?? turnStartTime;
      const fuseElapsedMs = Math.max(0, deps.clock.now() - startedAt);
      deps.channel.send("sync_reply", {
        matchId: state.matchId,
        requestId,
        state,
        turnId: state.turnId,
        fuseElapsedMs,
        strokes: {
          strokes: deps.getDrawing(),
          nextSeq,
        },
      });
    },

    stop(): void {
      pendingOps = [];
      if (strokeTimerCancel) {
        strokeTimerCancel();
        strokeTimerCancel = null;
      }
    },
  };
}
