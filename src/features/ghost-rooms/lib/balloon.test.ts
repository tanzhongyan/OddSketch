import { describe, expect, it } from "vitest";
import {
  balloonScale,
  balloonStage,
  cordTrack,
  fuseCord,
  inflateTrack,
  nextFuseChangeMs,
  secondsLeft,
} from "./balloon";

describe("cordTrack", () => {
  it("follows the cord's spark and shortens from whole to nothing", () => {
    const track = cordTrack(8);
    expect(track).toHaveLength(9);
    for (const frame of track) expect(frame.spark).toEqual(fuseCord(frame.offset).spark);
    expect(track[0]?.left).toBeCloseTo(1);
    expect(track.at(-1)?.left).toBeCloseTo(0);
    for (let i = 1; i < track.length; i++) {
      expect(track[i]?.left).toBeLessThan(track[i - 1]?.left ?? 0);
    }
  });
});

describe("balloon", () => {
  it("changes stage at 40, 66 and 85 percent", () => {
    expect([0, 0.39, 0.4, 0.65, 0.66, 0.84, 0.85, 1].map(balloonStage)).toEqual([
      "calm",
      "calm",
      "wobbling",
      "wobbling",
      "worried",
      "worried",
      "panicked",
      "panicked",
    ]);
  });

  it("scales from 1 to 1.76 and grows with the share", () => {
    expect(balloonScale(0, false)).toBe(1);
    expect(balloonScale(0.5, false)).toBeCloseTo(1.3);
    expect(balloonScale(1, false)).toBeCloseTo(1.76);
    expect(balloonScale(0.3, false)).toBeLessThan(balloonScale(0.6, false));
  });

  it("steps every 10 percent under reduced motion", () => {
    expect(balloonScale(0.19, true)).toBeCloseTo(1.06);
    expect(balloonScale(0.2, true)).toBeCloseTo(1.12);
    expect(balloonScale(1, true)).toBeCloseTo(1.6);
  });

  it("clamps out-of-range shares", () => {
    expect(balloonScale(-1, false)).toBe(1);
    expect(balloonScale(3, false)).toBeCloseTo(1.76);
  });

  it("counts whole seconds up", () => {
    expect(secondsLeft(15000, 0)).toBe(15);
    expect(secondsLeft(15000, 0.5)).toBe(8);
    expect(secondsLeft(15000, 1)).toBe(0);
  });

  it("burns the fuse cord from its far end to the stem as the share grows", () => {
    expect(fuseCord(0).spark).toEqual([104, 4]);
    expect(fuseCord(1).spark).toEqual([55, 11]);
    expect(fuseCord(1).d).toBe("M55 11Q55 11 55 11");
    expect(fuseCord(0.5).spark[0]).toBeLessThan(fuseCord(0.25).spark[0]);
    expect(fuseCord(-1)).toEqual(fuseCord(0));
    expect(fuseCord(2)).toEqual(fuseCord(1));
  });
});

describe("inflateTrack", () => {
  const at = (share: number) => {
    const { keyframes } = inflateTrack(false);
    const next = Math.max(
      1,
      keyframes.findIndex((k) => k.offset >= share),
    );
    const a = keyframes[next - 1];
    const b = keyframes[next];
    if (!a || !b) return Number.NaN;
    return a.scale + ((b.scale - a.scale) * (share - a.offset)) / (b.offset - a.offset);
  };

  it("matches balloonScale along the whole fuse", () => {
    for (const share of [0, 0.2, 0.5, 0.66, 0.75, 0.9, 1]) {
      expect(at(share)).toBeCloseTo(balloonScale(share, false));
    }
    expect(inflateTrack(false).easing).toBe("linear");
  });

  it("steps ten times to 1.6 under reduced motion", () => {
    const track = inflateTrack(true);
    expect(track.easing).toBe("steps(10, jump-end)");
    expect(track.keyframes.at(-1)?.scale).toBeCloseTo(balloonScale(1, true));
  });
});

describe("nextFuseChangeMs", () => {
  it("waits for the next stage, then for the fuse to run out", () => {
    expect(nextFuseChangeMs(10_000, 0, false)).toBeCloseTo(4000);
    expect(nextFuseChangeMs(10_000, 4000, false)).toBeCloseTo(2600);
    expect(nextFuseChangeMs(10_000, 7000, false)).toBeCloseTo(1500);
    expect(nextFuseChangeMs(10_000, 9000, false)).toBeCloseTo(1000);
    expect(nextFuseChangeMs(10_000, 10_000, false)).toBeNull();
  });

  it("also waits for each seconds number when asked", () => {
    expect(nextFuseChangeMs(10_000, 0, true)).toBe(1000);
    expect(nextFuseChangeMs(10_000, 250, true)).toBe(750);
    expect(nextFuseChangeMs(10_000, 3900, true)).toBeCloseTo(100);
  });
});
