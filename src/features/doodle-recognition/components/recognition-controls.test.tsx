import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecognitionControls } from "./recognition-controls";

const noop = () => {};

describe("RecognitionControls", () => {
  it("shows the guess and the submit label together", () => {
    const html = renderToStaticMarkup(
      <RecognitionControls
        guess={{ label: "hot_dog", confidence: 0.5 }}
        canvasEmpty={false}
        status="ready"
        verb="Pass it"
        onSubmit={noop}
      />,
    );
    expect(html).toContain(">hot dog</b>");
    expect(html).toContain("Pass it: hot dog");
  });

  it("hides a stale guess and asks for a drawing when the canvas is empty", () => {
    const html = renderToStaticMarkup(
      <RecognitionControls
        guess={{ label: "pizza", confidence: 0.9 }}
        canvasEmpty
        status="ready"
        verb="Bury it"
        onSubmit={noop}
      />,
    );
    expect(html).toContain("Draw something");
    expect(html).not.toContain("Ghost says");
  });

  it("keeps the empty bubble's space when reserveGuess is set", () => {
    const html = renderToStaticMarkup(
      <RecognitionControls
        guess={null}
        canvasEmpty={false}
        status="ready"
        verb="Bury it"
        reserveGuess
        onSubmit={noop}
      />,
    );
    expect(html).toMatch(/<p[^>]*invisible/);
  });

  it.each([
    ["loading", "Waking the Ghost"],
    ["error", "could not wake up"],
  ] as const)("explains the %s state", (status, text) => {
    const html = renderToStaticMarkup(
      <RecognitionControls
        guess={null}
        canvasEmpty={false}
        status={status}
        verb="Bury it"
        onSubmit={noop}
      />,
    );
    expect(html).toContain(text);
  });
});
