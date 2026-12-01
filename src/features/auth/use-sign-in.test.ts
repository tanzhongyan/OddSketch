import { describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({ env: {} }));

import { signInToast } from "./use-sign-in";

describe("signInToast", () => {
  it("names the player on a plain link", () => {
    expect(signInToast({ kind: "linked", provider: "google" }, "Moss Mole 1234")).toBe(
      "Signed in as Moss Mole 1234. Your guest progress came with you.",
    );
  });

  it("says the guest points and items came along after a merge", () => {
    expect(
      signInToast(
        { kind: "merged", provider: "discord", result: { merged: true, points: 5, items: 0 } },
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
