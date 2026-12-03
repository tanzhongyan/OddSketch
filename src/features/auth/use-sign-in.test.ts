import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({ env: {} }));

const flags = vi.hoisted(() => ({ password_login: false as boolean | undefined }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: flags.password_login === undefined ? undefined : flags }),
}));
vi.mock("~/trpc/react", () => ({
  useTRPC: () => ({ flags: { get: { queryOptions: () => ({}) } } }),
}));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEmailSignIn, type SignInSettle, signInToast, useSignIn } from "./use-sign-in";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

function AccountMenu({ settle }: { settle: SignInSettle }) {
  useSignIn({ settle });
  return null;
}
function ShopDialog() {
  useSignIn();
  return null;
}

describe("guest merge after an email log-in", () => {
  it("merges the kept guest from a surface other than the account menu", async () => {
    const mergeGuest = vi.fn(async () => ({ merged: true, points: 5, items: 0 }));
    const refresh = vi.fn(async () => "Kim");
    renderToStaticMarkup(createElement(AccountMenu, { settle: { mergeGuest, refresh } }));
    renderToStaticMarkup(createElement(ShopDialog));
    await afterEmailSignIn("guest-token");
    expect(mergeGuest).toHaveBeenCalledWith("guest-token");
    expect(toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest points and items came with you.",
    );
  });

  it("does not merge when no guest token was kept", async () => {
    const mergeGuest = vi.fn(async () => ({ merged: true, points: 5, items: 0 }));
    renderToStaticMarkup(
      createElement(AccountMenu, { settle: { mergeGuest, refresh: async () => "Kim" } }),
    );
    await afterEmailSignIn(null);
    expect(mergeGuest).not.toHaveBeenCalled();
  });
});

function EmailSlot() {
  return createElement("div", null, useSignIn().belowProviders ?? null);
}

describe("useSignIn belowProviders", () => {
  it("renders no email UI while password_login is off", () => {
    flags.password_login = false;
    expect(renderToStaticMarkup(createElement(EmailSlot))).toBe("<div></div>");
  });

  it("renders no email UI before the flags have loaded", () => {
    flags.password_login = undefined;
    expect(renderToStaticMarkup(createElement(EmailSlot))).toBe("<div></div>");
  });

  it("renders the email sign-in under the providers while password_login is on", () => {
    flags.password_login = true;
    expect(renderToStaticMarkup(createElement(EmailSlot))).toContain("or use email");
  });
});

describe("signInToast", () => {
  it("names the player on a plain link", () => {
    expect(signInToast({ kind: "linked", provider: "google" }, "Moss Mole 1234")).toBe(
      "Signed in as Moss Mole 1234. Your guest progress came with you.",
    );
  });

  it("says the guest points and items came along after a merge", () => {
    expect(
      signInToast(
        { kind: "merged", provider: "google", result: { merged: true, points: 5, items: 0 } },
        "Kim",
      ),
    ).toBe("Signed in as Kim. Your guest points and items came with you.");
  });

  it("says the guest points stayed behind when the merge moved nothing", () => {
    expect(signInToast({ kind: "merge_failed", provider: "google" }, "Kim")).toBe(
      "Signed in as Kim. Your guest points stayed behind.",
    );
  });

  it("asks to try again after a failed sign-in", () => {
    expect(signInToast({ kind: "failed" }, null)).toBe("Sign-in did not finish. Try again.");
  });

  it("shows no toast for a conflict or no return", () => {
    expect(signInToast({ kind: "conflict", provider: "google" }, null)).toBeNull();
    expect(signInToast(null, null)).toBeNull();
  });
});
