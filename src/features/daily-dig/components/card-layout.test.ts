import { describe, expect, it } from "vitest";
import { facingFor, layoutCards, sideFor } from "./card-layout";

const base = { cardW: 96, cardH: 72, gap: 8, centreX: 210, offsetX: 120 };

describe("sideFor", () => {
  it("puts even round indexes (rounds 1, 3, 5, 7) on the left", () => {
    expect([0, 1, 2, 3].map(sideFor)).toEqual(["left", "right", "left", "right"]);
  });
});

describe("facingFor", () => {
  it("follows the 6-step cycle: rounds 1-2 right, 3-4 left, 5 left, 6 right, 7 right", () => {
    const faces = [0, 1, 2, 3, 4, 5, 6].map(facingFor);
    expect(faces).toEqual(["right", "right", "left", "left", "left", "right", "right"]);
  });

  it("repeats the cycle every 6 rounds past round 7", () => {
    expect(facingFor(7)).toBe(facingFor(1));
    expect(facingFor(8)).toBe(facingFor(2));
    expect(facingFor(12)).toBe(facingFor(0));
  });
});

describe("layoutCards with blocked boxes (scale tags)", () => {
  it("moves a card down past a scale tag it would cover, leaving an 8 px gap", () => {
    // A tag 22 px tall at y 90 to 112, on the left side where card 0 sits.
    const blocked = [{ top: 90, bottom: 112, x0: 210 - 120 - 96, x1: 210 - 120 - 96 + 56 }];
    const [first] = layoutCards({ ...base, depthPx: [100], tagW: [0], blocked });
    expect(first?.top).toBe(120);
    expect(first?.dotTop).toBe(100);
  });

  it("leaves a card alone when it clears the tag horizontally", () => {
    // Left card spans x -6 to 90; this tag starts at 95, so the two do not share a column.
    const blocked = [{ top: 90, bottom: 112, x0: 95, x1: 120 }];
    const [first] = layoutCards({ ...base, depthPx: [100], tagW: [0], blocked });
    expect(first?.top).toBe(64);
  });
});

describe("layoutCards", () => {
  it("keeps the true depth on the dot and the card centred on it when nothing is in the way", () => {
    const [first] = layoutCards({ ...base, depthPx: [300], tagW: [40] });
    expect(first).toMatchObject({ side: "left", facing: "right", dotTop: 300, top: 300 - 36 });
  });

  it("pushes a card down to leave an 8 px gap below the card above it on the same side", () => {
    const cards = layoutCards({ ...base, depthPx: [100, 100, 100], tagW: [0, 0, 0] });
    // Card 0 (left) at 100 - 36 = 64. Card 1 (right) does not share a side, so it keeps its place.
    // Card 2 (left) sits on card 0 and moves to 64 + 72 + 8 = 144.
    expect(cards[0]?.top).toBe(64);
    expect(cards[1]?.top).toBe(64);
    expect(cards[2]?.top).toBe(144);
    expect(cards[2]?.dotTop).toBe(100);
  });
});
