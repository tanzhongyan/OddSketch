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
  it("shows the visible label Login to unlock power-ups, not the link sentence", () => {
    const html = renderToStaticMarkup(<PowerUpButton {...base} isLinked={false} />);
    expect(html).toContain("<span>Login to unlock power-ups</span>");
    expect(html).not.toContain(">Link your account");
  });

  it("names the button by its visible label followed by the full reason", () => {
    const html = renderToStaticMarkup(<PowerUpButton {...base} isLinked={false} />);
    expect(html).toContain(
      'aria-label="Login to unlock power-ups: link your account to use power-ups"',
    );
  });
});
