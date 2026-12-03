import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { SignInState } from "~/features/auth";
import { AccountPanelView, type AccountPanelViewProps } from "./account-panel";

vi.mock("~/features/auth", () => ({}));

const signIn: SignInState = {
  pending: null,
  error: null,
  conflict: null,
  onLink: () => {},
  onSwitch: () => {},
  onStay: () => {},
};
const linked: AccountPanelViewProps["view"] = {
  status: "linked",
  handle: "Moody Teapot 4821",
  provider: "google",
  character: null,
  balance: 1240,
};
const markup = (props: Partial<AccountPanelViewProps>) =>
  renderToStaticMarkup(
    <AccountPanelView
      view={{ status: "guest", balance: 20 }}
      signIn={signIn}
      signingOut={false}
      onSignOut={() => {}}
      {...props}
    />,
  );
const render = (props: Partial<AccountPanelViewProps>) =>
  markup(props)
    .replace(/<\/(p|h2|h3|div|button|a)>/g, " ")
    .replace(/<[^>]+>/g, "");

describe("AccountPanelView", () => {
  it("says a player who signed in by email is signed in with email", () => {
    expect(render({ view: { ...linked, provider: "email" } })).toContain("Signed in with email");
  });

  it("offers a guest Google only, the points and the theme", () => {
    const text = render({});
    expect(text).toContain("Save your bones");
    expect(text).toContain("Sign in with Google");
    expect(text).not.toContain("Discord");
    expect(text).toContain("20 pts");
    expect(text).toContain("Redeem points for power-ups and cosmetics");
    expect(text).toContain("Theme");
    expect(text).not.toContain("Sign out");
  });

  it("shows a linked player's handle, provider, points, profile link and sign out", () => {
    const text = render({ view: linked });
    expect(text).toContain("Moody Teapot 4821");
    expect(text).toContain("Signed in with Google");
    expect(text).toContain("1,240 pts");
    expect(text).toContain("Profile");
    expect(text).toContain("Sign out");
    expect(text).not.toContain("Save your bones");
  });

  it("shows the handle's first letter when no character art is equipped", () => {
    expect(markup({ view: linked })).toMatch(/aria-hidden="true"[^>]*>M<\/span>/);
  });

  it("shows the conflict step for a guest", () => {
    const text = render({ signIn: { ...signIn, conflict: "google" } });
    expect(text).toContain("That Google account already has a player.");
    expect(text).toContain("Switch to that player");
  });

  it("reads Signing out... while the sign-out runs", () => {
    expect(render({ view: linked, signingOut: true })).toContain("Signing out...");
  });
});
