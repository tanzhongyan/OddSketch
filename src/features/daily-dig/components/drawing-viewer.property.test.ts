import fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dialog } from "~/shared/components/ui/dialog";
import { stepIndex, ViewerBody, type ViewerRound } from "./drawing-viewer";

describe("stepIndex", () => {
  it("keeps the index inside the rounds for any start and any -1/+1 steps", () => {
    fc.assert(
      fc.property(
        fc
          .integer({ min: 1, max: 20 })
          .chain((length) =>
            fc.tuple(
              fc.constant(length),
              fc.integer({ min: 0, max: length - 1 }),
              fc.array(fc.constantFrom(-1, 1), { maxLength: 40 }),
            ),
          ),
        ([length, start, steps]) => {
          let index = start;
          for (const delta of steps) {
            index = stepIndex(index, delta, length);
            expect(index).toBeGreaterThanOrEqual(0);
            expect(index).toBeLessThanOrEqual(length - 1);
          }
        },
      ),
    );
  });
});

describe("ViewerBody title", () => {
  it("reads the round title for any rounds list and index", () => {
    const round = fc.record({
      round: fc.integer({ min: 1, max: 99 }),
      depthMetres: fc.integer({ min: 0, max: 5000 }),
      drawing: fc.constant(null),
      frame: fc.constant(null),
      pen: fc.constant(null),
      label: fc.constant(null),
      tier: fc.constant(null),
      best: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc
          .array(round, { minLength: 1, maxLength: 20 })
          .chain((rounds) =>
            fc.tuple(fc.constant(rounds), fc.integer({ min: 0, max: rounds.length - 1 })),
          ),
        ([rounds, index]) => {
          const html = renderToStaticMarkup(
            createElement(
              Dialog,
              { open: true },
              createElement(ViewerBody, {
                round: rounds[index] as ViewerRound,
                index,
                total: rounds.length,
                onStep: () => {},
              }),
            ),
          );
          expect(html).toContain(`Round ${rounds[index]?.round} of ${rounds.length}`);
        },
      ),
    );
  });
});
