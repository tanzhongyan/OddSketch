import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RATING_ANNOUNCEMENT, RatingAskView, type RatingAskViewProps } from "./rating-ask";

const base: RatingAskViewProps = {
  score: null,
  note: "",
  phase: "open",
  announcement: RATING_ANNOUNCEMENT,
  onSelectScore: () => {},
  onNoteChange: () => {},
  onSend: () => {},
  onDismiss: () => {},
};

const render = (props: Partial<RatingAskViewProps> = {}) =>
  renderToStaticMarkup(<RatingAskView {...base} {...props} />);
const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("RatingAskView", () => {
  it("renders the heading, three rating chips, disabled Send and Not now", () => {
    const html = render();
    expect(html).toContain('data-variant="dashed"');
    expect(text(html)).toContain("How was that?");
    expect(text(html)).toContain("Meh");
    expect(text(html)).toContain("Fine");
    expect(text(html)).toContain("Loved it");
    expect(text(html)).toContain("Send");
    expect(text(html)).toContain("Not now");
    expect(html).toContain('aria-live="polite"');
    expect(text(html)).toContain(RATING_ANNOUNCEMENT);
    expect(html).not.toContain("Tell us more (optional)");
    expect(html).toMatch(/disabled=""[^>]*>Send</);
  });

  it("shows the optional note textarea and enables Send once a choice is picked", () => {
    const html = render({ score: 3, note: "Loved the fast rounds." });
    expect(html).toContain('aria-pressed="true"');
    expect(text(html)).toContain("Tell us more (optional)");
    expect(text(html)).toContain("Loved the fast rounds.");
    expect(html).not.toMatch(/disabled=""[^>]*>Send</);
  });

  it("shows an alert when submitting fails and keeps the choice", () => {
    const html = render({ score: 2, error: true });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain("Could not send. Try again.");
    expect(html).toContain('aria-pressed="true"');
  });

  it("renders the thanks state after sending", () => {
    const html = render({ score: 3, phase: "thanks" });
    expect(text(html)).toContain("Thanks. That helps.");
    expect(text(html)).not.toContain("How was that?");
  });
});
