import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LinkCtaView, type LinkCtaViewProps } from "./link-cta";

const base: LinkCtaViewProps = {
  pending: null,
  error: null,
  conflict: null,
  onLink: () => {},
  onSwitch: () => {},
  onStay: () => {},
};
const render = (props: Partial<LinkCtaViewProps> = {}) =>
  renderToStaticMarkup(<LinkCtaView {...base} {...props} />);
const text = (html: string) => html.replace(/<[^>]+>/g, "");
const disabledButtons = (html: string) => (html.match(/<button[^>]* disabled=""/g) ?? []).length;

describe("LinkCtaView", () => {
  it("offers Google only with the Save your bones heading", () => {
    const html = render();
    expect(text(html)).toContain("Save your bones");
    expect(text(html)).toContain("Sign in with Google");
    expect(text(html)).not.toContain("Discord");
    expect(disabledButtons(html)).toBe(0);
  });

  it("reads Opening Google... on the chosen button and disables it", () => {
    const html = render({ pending: "google" });
    expect(text(html)).toContain("Opening Google...");
    expect(disabledButtons(html)).toBe(1);
  });

  it("shows the error as an alert", () => {
    const html = render({ error: "Could not open Google. Try again." });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain("Could not open Google. Try again.");
  });

  it("shows the conflict step with its two choices and no provider buttons", () => {
    const t = text(render({ conflict: "google" }));
    expect(t).toContain("That Google account already has a player.");
    expect(t).toContain(
      "Your guest points, items and digs move to that player. Days that player already dug keep their own dig.",
    );
    expect(t).toContain("Switch to that player");
    expect(t).toContain("Stay a guest");
    expect(t).not.toContain("Sign in with Google");
  });

  it("keeps the caller's note", () => {
    expect(text(render({ note: "Buying needs a linked account." }))).toContain(
      "Buying needs a linked account.",
    );
  });

  it("drops the card chrome when compact and takes the heading level", () => {
    const html = render({ density: "compact", headingLevel: 3 });
    expect(html).not.toContain('data-variant="dashed"');
    expect(html).toContain("<h3");
    expect(render()).toContain('data-variant="dashed"');
  });
});

describe("LinkCtaView belowProviders", () => {
  it("puts the email slot under the Google button", () => {
    const html = renderToStaticMarkup(<LinkCtaView {...base} belowProviders={<p>EMAIL SLOT</p>} />);
    expect(text(html)).toContain("Sign in with Google");
    expect(text(html).indexOf("EMAIL SLOT")).toBeGreaterThan(text(html).indexOf("Google"));
  });

  it("drops the email slot in the conflict step, which has no Google button", () => {
    const html = renderToStaticMarkup(
      <LinkCtaView {...base} conflict="google" belowProviders={<p>EMAIL SLOT</p>} />,
    );
    expect(text(html)).not.toContain("EMAIL SLOT");
  });
});
