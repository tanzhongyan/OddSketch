import { EXTRA_TIME_MS } from "@repo/shared/contract";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  COUNTDOWN_MS,
  initialRound,
  ROUND_MS,
  type RoundState,
  roundClock,
  roundReducer,
} from "./round";

type Step =
  | { kind: "tick"; gap: number }
  | { kind: "open"; gap: number }
  | { kind: "cancel"; gap: number }
  | { kind: "apply"; gap: number; roundMs: number };

const gap = fc.integer({ min: 0, max: 12_000 });
const stepArb: fc.Arbitrary<Step> = fc.oneof(
  gap.map((g) => ({ kind: "tick" as const, gap: g })),
  gap.map((g) => ({ kind: "open" as const, gap: g })),
  gap.map((g) => ({ kind: "cancel" as const, gap: g })),
  fc
    .record({ gap, roundMs: fc.constantFrom(ROUND_MS, ROUND_MS + EXTRA_TIME_MS) })
    .map((r) => ({ kind: "apply" as const, ...r })),
);

function drawingAt(nowMs: number): RoundState {
  return [
    { type: "MODEL_READY", nowMs: 0 } as const,
    { type: "START", nowMs: nowMs - COUNTDOWN_MS } as const,
    { type: "TICK", nowMs } as const,
  ].reduce(roundReducer, initialRound());
}

describe("Property 8: a pause never adds drawing time", () => {
  it("submits exactly when the time drawn since the last start or apply reaches roundMs", () => {
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 40 }), (steps) => {
        let now = 10_000;
        let state = drawingAt(now);
        let used = 0;
        let limit = ROUND_MS;
        let paused = false;
        let powerUpUsed = false;
        let done = false;

        for (const step of steps) {
          now += step.gap;
          if (!paused) used += step.gap;

          if (step.kind === "tick") {
            state = roundReducer(state, { type: "TICK", nowMs: now });
            if (!paused && used >= limit) done = true;
          } else if (step.kind === "open") {
            state = roundReducer(state, { type: "POWER_UP_OPEN", nowMs: now });
            if (!paused && !powerUpUsed) {
              if (used >= limit) done = true;
              else paused = true;
            }
          } else if (step.kind === "cancel") {
            state = roundReducer(state, { type: "POWER_UP_CANCEL", nowMs: now });
            paused = false;
          } else {
            state = roundReducer(state, {
              type: "POWER_UP_APPLIED",
              powerUpId: "extra_time",
              roundMs: step.roundMs,
              nowMs: now,
            });
            if (paused) {
              paused = false;
              used = 0;
              limit = step.roundMs;
              powerUpUsed = true;
            }
          }

          if (done) {
            expect(state.phase).toBe("submitting");
            expect(state.answer).toEqual({ label: null, confidence: 0 });
            return;
          }
          expect(state.phase).toBe(paused ? "paused" : "drawing");
          expect(roundClock(state, now).secondsLeft).toBe(
            Math.ceil(Math.max(0, limit - used) / 1000),
          );
        }
      }),
      { numRuns: 500 },
    );
  });
});
