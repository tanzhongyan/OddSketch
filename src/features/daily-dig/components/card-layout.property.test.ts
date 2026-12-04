import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { facingFor, layoutCards, sideFor } from "./card-layout";

const GAP = 8;
const sizes = fc.constantFrom({ cardW: 96, cardH: 72 }, { cardW: 64, cardH: 48 });
const roundsArb = fc.array(fc.integer({ min: 0, max: 4000 }), { minLength: 1, maxLength: 12 });
const tagArbP6 = fc.array(
  fc.record({
    top: fc.integer({ min: 0, max: 4000 }),
    x0: fc.constantFrom(-100, -60, 60, 80),
    w: fc.constantFrom(56, 66),
  }),
  { maxLength: 8 },
);

function boxes(
  input: { cardW: number; cardH: number; centreX: number; offsetX: number },
  depthPx: number[],
  tagW: number[],
) {
  return layoutCards({ ...input, gap: GAP, depthPx, tagW }).map((c, i) => {
    const tag = tagW[i] ?? 0;
    const left = c.side === "left";
    const x0 =
      (left ? input.centreX - input.offsetX - input.cardW : input.centreX + input.offsetX) -
      (c.facing === "left" ? tag : 0);
    const x1 =
      (left ? input.centreX - input.offsetX : input.centreX + input.offsetX + input.cardW) +
      (c.facing === "right" ? tag : 0);
    return { x0, x1, top: c.top, bottom: c.top + input.cardH, c };
  });
}

describe("layoutCards properties", () => {
  it("P1: no two card boxes overlap and every pair sharing a column keeps an 8 px gap", () => {
    fc.assert(
      fc.property(
        sizes,
        roundsArb,
        fc.array(fc.nat(40), { minLength: 12, maxLength: 12 }),
        (s, depths, tags) => {
          const input = { ...s, centreX: 210, offsetX: 120 };
          const bs = boxes(input, depths, tags);
          bs.forEach((a, i) => {
            for (const b of bs.slice(i + 1)) {
              const sharesX = a.x0 < b.x1 && b.x0 < a.x1;
              if (!sharesX) continue;
              const vertGap = Math.max(b.top - a.bottom, a.top - b.bottom);
              expect(vertGap).toBeGreaterThanOrEqual(GAP);
            }
          });
        },
      ),
    );
  });

  it("P2: no neighbouring pair has the left card facing right while the right card faces left", () => {
    fc.assert(
      fc.property(roundsArb, (depths) => {
        const cards = layoutCards({
          cardW: 96,
          cardH: 72,
          gap: GAP,
          centreX: 210,
          offsetX: 120,
          depthPx: depths,
          tagW: depths.map(() => 0),
        });
        for (let i = 0; i + 1 < cards.length; i++) {
          // Neighbours on the shaft: the card on the left side and the one on the right side.
          const pair = [cards[i], cards[i + 1]];
          const left = pair.find((c) => c?.side === "left");
          const right = pair.find((c) => c?.side === "right");
          expect(left && right).toBeTruthy();
          expect(!(left?.facing === "right" && right?.facing === "left")).toBe(true);
        }
      }),
    );
  });

  it("P3: dotTop is the true depth and top is never above dotTop minus half the card", () => {
    fc.assert(
      fc.property(sizes, roundsArb, (s, depths) => {
        const cards = layoutCards({
          ...s,
          centreX: 210,
          offsetX: 120,
          gap: GAP,
          depthPx: depths,
          tagW: depths.map(() => 0),
        });
        cards.forEach((c, i) => {
          expect(c.dotTop).toBe(depths[i]);
          expect(c.top).toBeGreaterThanOrEqual((depths[i] ?? 0) - s.cardH / 2);
        });
      }),
    );
  });

  it("P5: no card box overlaps a blocked box (scale tag), with an 8 px gap, for any rounds and tags", () => {
    const tagArb = fc.array(
      fc.record({
        top: fc.integer({ min: 0, max: 4000 }),
        h: fc.constant(22),
        x0: fc.constantFrom(-100, -60, 60, 80),
        w: fc.constantFrom(56, 40),
      }),
      { maxLength: 8 },
    );
    fc.assert(
      fc.property(sizes, roundsArb, tagArb, (s, depths, tags) => {
        const blocked = tags.map((t) => ({
          top: t.top,
          bottom: t.top + t.h,
          x0: t.x0,
          x1: t.x0 + t.w,
        }));
        const cards = layoutCards({
          ...s,
          centreX: 0,
          offsetX: 56,
          gap: GAP,
          depthPx: depths,
          tagW: depths.map(() => 0),
          blocked,
        });
        cards.forEach((c) => {
          const cx0 = c.x;
          const cx1 = c.x + s.cardW;
          const top = c.top;
          const bottom = c.top + s.cardH;
          for (const b of blocked) {
            const sharesX = cx0 < b.x1 && b.x0 < cx1;
            if (!sharesX) continue;
            const vertGap = Math.max(b.top - bottom, top - b.bottom);
            expect(vertGap).toBeGreaterThanOrEqual(GAP);
          }
        });
      }),
    );
  });

  it("P6: rotated card boxes (tilt about the dot) keep the 8 px gap from cards and tags", () => {
    // Independent of the layout code: the corners of each card, as drawn, rotated about its dot.
    const rotatedBox = (
      b: { x0: number; x1: number; top: number; bottom: number },
      pivotX: number,
      pivotY: number,
      deg: number,
    ) => {
      const r = (deg * Math.PI) / 180;
      const pts = [
        [b.x0, b.top],
        [b.x1, b.top],
        [b.x1, b.bottom],
        [b.x0, b.bottom],
      ].map(([x, y]) => {
        const dx = (x ?? 0) - pivotX;
        const dy = (y ?? 0) - pivotY;
        return [
          pivotX + dx * Math.cos(r) - dy * Math.sin(r),
          pivotY + dx * Math.sin(r) + dy * Math.cos(r),
        ];
      });
      const xs = pts.map((p) => p[0] ?? 0);
      const ys = pts.map((p) => p[1] ?? 0);
      return {
        x0: Math.min(...xs),
        x1: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      };
    };
    const tiltArb = fc.array(fc.double({ min: -6, max: 6, noNaN: true }), {
      minLength: 12,
      maxLength: 12,
    });
    fc.assert(
      fc.property(sizes, roundsArb, tiltArb, tagArbP6, (s, depths, tilts, tags) => {
        const blocked = tags.map((t) => ({
          top: t.top,
          bottom: t.top + 22,
          x0: t.x0,
          x1: t.x0 + t.w,
        }));
        const tiltDeg = tilts.slice(0, depths.length);
        const cards = layoutCards({
          ...s,
          centreX: 0,
          offsetX: 56,
          gap: GAP,
          depthPx: depths,
          tagW: depths.map(() => 0),
          blocked,
          tiltDeg,
        });
        const boxes = cards.map((c, i) => {
          const cx0 = c.x;
          const cx1 = c.x + s.cardW;
          return rotatedBox(
            { x0: cx0, x1: cx1, top: c.top, bottom: c.top + s.cardH },
            0,
            c.dotTop,
            tiltDeg[i] ?? 0,
          );
        });
        boxes.forEach((a, i) => {
          for (const b of blocked) {
            if (!(a.x0 < b.x1 && b.x0 < a.x1)) continue;
            expect(Math.max(b.top - a.bottom, a.top - b.bottom)).toBeGreaterThanOrEqual(GAP - 1e-6);
          }
          for (const b of boxes.slice(i + 1)) {
            if (!(a.x0 < b.x1 && b.x0 < a.x1)) continue;
            expect(Math.max(b.top - a.bottom, a.top - b.bottom)).toBeGreaterThanOrEqual(GAP - 1e-6);
          }
        });
        // Each card's bottom is the lowest point of its rotated box, so the shaft can grow to it.
        cards.forEach((c, i) => {
          expect(c.bottom).toBeCloseTo(boxes[i]?.bottom ?? 0, 6);
        });
      }),
    );
  });

  it("P4: sides alternate and facing follows the 6-step cycle for any index", () => {
    fc.assert(
      fc.property(fc.nat(200), (i) => {
        expect(sideFor(i)).toBe(i % 2 === 0 ? "left" : "right");
        expect(facingFor(i)).toBe(facingFor(i % 6));
      }),
    );
  });
});
