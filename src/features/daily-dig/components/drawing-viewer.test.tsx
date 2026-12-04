import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { Dialog } from "~/shared/components/ui/dialog";
import { DrawingViewer, ViewerBody, type ViewerRound } from "./drawing-viewer";

const rounds: ViewerRound[] = [
  {
    round: 1,
    depthMetres: 12,
    drawing: makeFakeDrawing(1),
    frame: null,
    pen: null,
    label: "hot_dog",
    tier: "crumb",
    best: false,
  },
  {
    round: 2,
    depthMetres: 30,
    drawing: null,
    frame: null,
    pen: null,
    label: null,
    tier: null,
    best: false,
  },
  {
    round: 3,
    depthMetres: 50,
    drawing: makeFakeDrawing(3),
    frame: "washi-tape",
    pen: "plain-crayon",
    label: "cat",
    tier: "nugget",
    best: true,
  },
];

function renderBody(index: number) {
  return renderToStaticMarkup(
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
}

describe("DrawingViewer", () => {
  it("renders no dialog when index is null", () => {
    expect(
      renderToStaticMarkup(
        createElement(DrawingViewer, {
          rounds,
          index: null,
          onIndexChange: () => {},
          onClose: () => {},
        }),
      ),
    ).toBe("");
  });

  it("shows the given round's title, depth and guess", () => {
    const html = renderBody(0);
    expect(html).toContain("Round 1 of 3");
    expect(html).toContain("Dug to 12 m");
    expect(html).toContain("The game guessed hot dog");
    expect(html).toContain("Crumb");
    expect(html).not.toContain("Best find");
  });

  it("shows the best find crown on the best round", () => {
    const html = renderBody(2);
    expect(html).toContain("Round 3 of 3");
    expect(html).toContain("👑 Best find");
  });

  it("shows Nothing dug up with no guess line or tier badge", () => {
    const html = renderBody(1);
    expect(html).toContain("Nothing dug up");
    expect(html).not.toContain("The game guessed");
    expect(html).not.toContain("data-tier");
  });

  it("names the step buttons and shows the position", () => {
    const html = renderBody(0);
    expect(html).toContain('aria-label="Previous round"');
    expect(html).toContain('aria-label="Next round"');
    expect(html).toContain("1 / 3");
  });

  it("disables the previous button on the first round and the next button on the last", () => {
    expect(renderBody(0)).toMatch(/<button(?=[^>]*aria-label="Previous round")[^>]*disabled/);
    expect(renderBody(2)).toMatch(/<button(?=[^>]*aria-label="Next round")[^>]*disabled/);
  });
});
