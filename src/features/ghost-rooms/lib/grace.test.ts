import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createGraceTracker, GRACE_MS } from "./grace";

describe("createGraceTracker", () => {
  it("19999 ms later the player is restored", () => {
    let currentTime = 1000;
    const tracker = createGraceTracker(() => currentTime);

    tracker.left("p1");
    currentTime += 19999;
    expect(tracker.returned("p1")).toBe(true);
  });

  it("20000 ms later the player is expired", () => {
    let currentTime = 1000;
    const tracker = createGraceTracker(() => currentTime);

    tracker.left("p1");
    currentTime += 20000;
    expect(tracker.expired()).toEqual(["p1"]);
  });

  it("returning clears the timer", () => {
    let currentTime = 1000;
    const tracker = createGraceTracker(() => currentTime);

    tracker.left("p1");
    expect(tracker.pending()).toEqual(["p1"]);
    expect(tracker.returned("p1")).toBe(true);
    expect(tracker.pending()).toEqual([]);

    currentTime += 25000;
    expect(tracker.expired()).toEqual([]);
  });

  it("a second leave does not restart the timer", () => {
    let currentTime = 1000;
    const tracker = createGraceTracker(() => currentTime);

    tracker.left("p1");
    currentTime += 10000;
    tracker.left("p1"); // second leave should not change leftAt

    currentTime += 10000; // now total elapsed from first leave is 20000 ms
    expect(tracker.expired()).toEqual(["p1"]);
  });

  it("expired() returns each id once", () => {
    let currentTime = 1000;
    const tracker = createGraceTracker(() => currentTime);

    tracker.left("p1");
    tracker.left("p2");
    currentTime += 20000;

    const firstExpired = tracker.expired();
    expect(firstExpired.sort()).toEqual(["p1", "p2"]);
    expect(tracker.expired()).toEqual([]);
    expect(tracker.pending()).toEqual([]);
  });

  it("a returned player after expiry is not restored", () => {
    let currentTime = 1000;
    const tracker = createGraceTracker(() => currentTime);

    tracker.left("p1");
    currentTime += 20000;
    expect(tracker.returned("p1")).toBe(false);
  });
});

describe("P6 grace property test", () => {
  it("satisfies P6 grace invariants", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 0, max: 100_000 }),
        fc.record({
          id: fc.string({ minLength: 1, maxLength: 8 }),
          lives: fc.integer({ min: 0, max: 5 }),
          points: fc.integer({ min: 0, max: 10000 }),
          answers: fc.integer({ min: 0, max: 10 }),
          out: fc.boolean(),
        }),
        (leaveTime, delta, playerState) => {
          const rejoinTime = leaveTime + delta;
          let currentTime = leaveTime;
          const tracker = createGraceTracker(() => currentTime);

          const playerSnapshot = JSON.parse(JSON.stringify(playerState));

          tracker.left(playerState.id);
          currentTime = rejoinTime;
          const restored = tracker.returned(playerState.id);

          expect(restored).toBe(rejoinTime - leaveTime < GRACE_MS);

          // Player state is untouched by the tracker
          expect(playerState).toEqual(playerSnapshot);
        },
      ),
    );
  });
});
