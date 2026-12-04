import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PowerUpButton } from "./power-up-button";

const base = {
  offers: [],
  used: false,
  isLinked: true,
  usesLeftToday: 3,
  onPick: vi.fn(),
};

describe("PowerUpButton when the player has no linked account", () => {
  it("shows the short visible label Power-ups, not the sentence", () => {
    const html = renderToStaticMarkup(<PowerUpButton {...base} isLinked={false} />);
    expect(html).toContain("<span>Power-ups</span>");
    expect(html).not.toContain(">Link your account");
  });

  it("keeps the full reason as the accessible name", () => {
    const html = renderToStaticMarkup(<PowerUpButton {...base} isLinked={false} />);
    expect(html).toContain('aria-label="Link your account to use power-ups"');
  });
});
