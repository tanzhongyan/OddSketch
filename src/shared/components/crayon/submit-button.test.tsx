import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GuessBubble } from "./guess-bubble";
import { SubmitButton } from "./submit-button";

const noop = () => {};

describe("SubmitButton", () => {
  it.each([
    [true, null, "Draw something"],
    [false, null, "Keep drawing"],
    [false, { label: "pizza", confidence: 0.01 }, "Keep drawing"],
  ])("is disabled when canvasEmpty is %s and the guess is %o", (canvasEmpty, guess, text) => {
    const html = renderToStaticMarkup(
      <SubmitButton canvasEmpty={canvasEmpty} guess={guess} verb="Bury it" onSubmit={noop} />,
    );
    expect(html).toContain(' disabled=""');
    expect(html).toContain(`>${text}<`);
  });

  it.each(["Bury it", "Pass it"] as const)("shows %s with the spaced label", (verb) => {
    const html = renderToStaticMarkup(
      <SubmitButton
        canvasEmpty={false}
        guess={{ label: "hot_dog", confidence: 0.5 }}
        verb={verb}
        onSubmit={noop}
      />,
    );
    expect(html).not.toContain(' disabled=""');
    expect(html).toContain(`${verb}: hot dog`);
    expect(html).not.toContain("off prompt");
  });

  it("marks an off-prompt guess and keeps it enabled", () => {
    const html = renderToStaticMarkup(
      <SubmitButton
        canvasEmpty={false}
        guess={{ label: "triangle", confidence: 0.5 }}
        verb="Bury it"
        offPrompt
        onSubmit={noop}
      />,
    );
    expect(html).toContain("off prompt");
    expect(html).not.toContain(' disabled=""');
  });

  it("submits the exact guess shown", () => {
    const guess = { label: "pizza", confidence: 0.5 };
    const onSubmit = vi.fn();
    const element = SubmitButton({ canvasEmpty: false, guess, verb: "Bury it", onSubmit });
    expect(isValidElement(element)).toBe(true);
    (element as ReactElement<{ onClick: () => void }>).props.onClick();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(guess);
  });
});

describe("GuessBubble", () => {
  it("is a hidden polite live region with no guess", () => {
    const html = renderToStaticMarkup(<GuessBubble guess={null} />);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("hidden");
    expect(html).not.toContain("Ghost says");
  });

  it("says the spaced label", () => {
    const html = renderToStaticMarkup(
      <GuessBubble guess={{ label: "hot_dog", confidence: 0.4 }} />,
    );
    expect(html).toContain("Ghost says: <b");
    expect(html).toContain(">hot dog</b>");
    expect(html).not.toMatch(/<p[^>]*hidden/);
  });
});
