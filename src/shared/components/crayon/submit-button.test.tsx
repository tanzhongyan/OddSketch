import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GuessBubble } from "./guess-bubble";
import { SubmitButton } from "./submit-button";

const noop = () => {};

describe("SubmitButton", () => {
  it.each([
    [true, null, "Bury it", "Draw something"],
    [true, { label: "pizza", confidence: 0.9 }, "Bury it", "Draw something"],
    [false, null, "Bury it", "Bury it: …"],
    [false, null, "Pass it", "Pass it: …"],
  ] as const)(
    "is disabled when canvasEmpty is %s and the guess is %o (%s)",
    (canvasEmpty, guess, verb, text) => {
      const html = renderToStaticMarkup(
        <SubmitButton canvasEmpty={canvasEmpty} guess={guess} verb={verb} onSubmit={noop} />,
      );
      expect(html).toContain('aria-disabled="true"');
      expect(html).toContain(`>${text}<`);
    },
  );

  it.each([0, 0.001, 0.05, 0.99])("is enabled for a guess at confidence %f", (confidence) => {
    const html = renderToStaticMarkup(
      <SubmitButton
        canvasEmpty={false}
        guess={{ label: "pizza", confidence }}
        verb="Bury it"
        onSubmit={noop}
      />,
    );
    expect(html).not.toContain('aria-disabled="true"');
    expect(html).toContain("Bury it: pizza");
    expect(html).not.toContain("Keep drawing");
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
    expect(html).not.toContain('aria-disabled="true"');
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
    expect(html).not.toContain('aria-disabled="true"');
  });

  it("keeps one focusable button across states instead of swapping elements", () => {
    const keep = renderToStaticMarkup(
      <SubmitButton canvasEmpty={false} guess={null} verb="Bury it" onSubmit={noop} />,
    );
    expect(keep).not.toMatch(/<button[^>]*\sdisabled=""/);
    expect(keep).toContain("<button");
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
  it("is hidden with no guess and keeps an empty polite status region", () => {
    const html = renderToStaticMarkup(<GuessBubble guess={null} />);
    expect(html).toContain('role="status"');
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
    expect(html).not.toMatch(/<p[^>]*aria-live/);
  });

  it("shows the confidence as a whole percentage", () => {
    const html = renderToStaticMarkup(
      <GuessBubble guess={{ label: "pizza", confidence: 0.624 }} />,
    );
    expect(html).toContain(">62%<");
  });

  it("looks the same for a sure and an unsure guess", () => {
    const strip = (html: string) => html.replace(/>\d+%</, "><");
    const unsure = renderToStaticMarkup(
      <GuessBubble guess={{ label: "pizza", confidence: 0.01 }} />,
    );
    const sure = renderToStaticMarkup(<GuessBubble guess={{ label: "pizza", confidence: 0.95 }} />);
    expect(strip(unsure)).toBe(strip(sure));
    expect(unsure).toContain("Ghost says: <b");
    expect(unsure).not.toContain("Ghost thinks");
  });
});
