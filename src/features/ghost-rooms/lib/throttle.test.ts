import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRateGate, createReceiveGate, GATES } from "./throttle";

describe("createRateGate", () => {
  it("passes the first call and blocks inside the gap", () => {
    let time = 1000;
    const gate = createRateGate(1000, () => time);
    expect(gate.tryPass()).toBe(true);

    time = 1500;
    expect(gate.tryPass()).toBe(false);

    time = 1999;
    expect(gate.tryPass()).toBe(false);
  });

  it("passes again at exactly the gap", () => {
    let time = 1000;
    const gate = createRateGate(1000, () => time);
    expect(gate.tryPass()).toBe(true);

    time = 1500;
    expect(gate.tryPass()).toBe(false);

    time = 2000;
    expect(gate.tryPass()).toBe(true);
  });

  it("msUntilReady reports the remainder", () => {
    let time = 1000;
    const gate = createRateGate(1000, () => time);
    expect(gate.msUntilReady()).toBe(0);

    expect(gate.tryPass()).toBe(true);
    expect(gate.msUntilReady()).toBe(1000);

    time = 1300;
    expect(gate.msUntilReady()).toBe(700);

    time = 2000;
    expect(gate.msUntilReady()).toBe(0);

    time = 2500;
    expect(gate.msUntilReady()).toBe(0);
  });

  it("GATES holds the spec values", () => {
    expect(GATES).toEqual({
      stroke: 50,
      guesses: 250,
      chat: 1000,
      chatReceive: 800,
      roomCard: 2000,
      syncRequest: 2000,
    });
  });
});

describe("createReceiveGate", () => {
  it("drops a second chat from the same sender 700 ms later and accepts at 800 ms", () => {
    let time = 1000;
    const gate = createReceiveGate(800, () => time);
    expect(gate.accept("user_1")).toBe(true);

    time = 1700;
    expect(gate.accept("user_1")).toBe(false);

    time = 1800;
    expect(gate.accept("user_1")).toBe(true);
  });

  it("tracks senders separately", () => {
    let time = 1000;
    const gate = createReceiveGate(800, () => time);
    expect(gate.accept("user_1")).toBe(true);

    time = 1100;
    expect(gate.accept("user_2")).toBe(true);

    time = 1500;
    expect(gate.accept("user_1")).toBe(false);
    expect(gate.accept("user_2")).toBe(false);

    time = 1800;
    expect(gate.accept("user_1")).toBe(true);
    expect(gate.accept("user_2")).toBe(false);

    time = 1900;
    expect(gate.accept("user_2")).toBe(true);
  });
});

describe("rate gate property (P8)", () => {
  it("P8: For any gap G from 1 to 5000 and any non-decreasing sequence of attempt times, the times at which tryPass returned true are pairwise at least G apart", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        fc.array(fc.integer({ min: 0, max: 1_000_000 }), {
          minLength: 1,
          maxLength: 200,
        }),
        (gap, rawTimes) => {
          const sortedTimes = [...rawTimes].sort((a, b) => a - b);
          let currentTime = 0;
          const gate = createRateGate(gap, () => currentTime);
          const acceptedTimes: number[] = [];

          for (const t of sortedTimes) {
            currentTime = t;
            if (gate.tryPass()) {
              acceptedTimes.push(t);
            }
          }

          const first = acceptedTimes[0];
          expect(first).toBeDefined();
          expect(first).toBe(sortedTimes[0]);

          for (let i = 1; i < acceptedTimes.length; i++) {
            const prev = acceptedTimes[i - 1];
            const curr = acceptedTimes[i];
            if (prev !== undefined && curr !== undefined) {
              expect(curr - prev).toBeGreaterThanOrEqual(gap);
            }
          }
        },
      ),
    );
  });
});
