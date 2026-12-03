import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BURST } from "../lib/pumpkin-motion";
import type { RoomSound } from "../lib/room-sound";
import { burstPlan, PumpkinBurst } from "./pumpkin-burst";

const silent: RoomSound = {
  setEnabled() {},
  unlock() {},
  tick() {},
  crack() {},
  fizz() {},
  boom() {},
  pop() {},
  patter() {},
};

describe("burstPlan", () => {
  it("throws twelve rind pieces and eight seeds", () => {
    const plan = burstPlan(7);
    expect(plan.filter((p) => p.kind === "rind")).toHaveLength(BURST.pieceCount);
    expect(plan.filter((p) => p.kind === "seed")).toHaveLength(BURST.seedCount);
  });

  it("is the same for the same turn and different for another turn", () => {
    expect(burstPlan(7)).toEqual(burstPlan(7));
    expect(burstPlan(7)).not.toEqual(burstPlan(8));
  });

  it("lands every piece inside the box below the pumpkin centre", () => {
    for (const seq of [1, 2, 3, 99]) {
      for (const p of burstPlan(seq)) {
        const y = 55 + p.land[1];
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(100);
      }
    }
  });

  it("finishes the whole explosion inside 2.5 s", () => {
    const landAt = BURST.windUpMs + BURST.freezeMs + BURST.flyMs + BURST.fallMs;
    expect(landAt + BURST.fadeAfterLandMs).toBeLessThan(2500);
  });
});

describe("PumpkinBurst", () => {
  it("draws every piece and the POP label when motion is on", () => {
    const out = renderToStaticMarkup(<PumpkinBurst seq={4} sound={silent} />);
    expect(out.split("data-piece=").length - 1).toBe(BURST.pieceCount + BURST.seedCount);
    expect(out).toContain("pointer-events-none");
    expect(out).toContain("POP!");
  });

  it("shows only the static POP under reduced motion", () => {
    const out = renderToStaticMarkup(<PumpkinBurst seq={4} reducedMotion sound={silent} />);
    expect(out).toContain("POP!");
    expect(out).not.toContain("data-piece");
    expect(out).not.toContain("opacity:0");
  });
});
