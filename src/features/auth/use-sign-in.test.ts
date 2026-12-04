import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/shared/config/env", () => ({ env: {} }));

const flags = vi.hoisted(() => ({ password_login: false as boolean | undefined }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: flags.password_login === undefined ? undefined : flags }),
}));
vi.mock("~/trpc/react", () => ({
  useTRPC: () => ({ flags: { get: { queryOptions: () => ({}) } } }),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const email = vi.hoisted(() => ({ logInWithPassword: vi.fn() }));
vi.mock("./email", async (original) => ({
  ...(await original<typeof import("./email")>()),
  logInWithPassword: email.logInWithPassword,
}));

const session = vi.hoisted(() => ({
  keepGuest: vi.fn(),
  restoreGuest: vi.fn(),
  saveIntent: vi.fn(),
  signedInPlayerId: vi.fn(),
}));
vi.mock("./switch", async (original) => ({
  ...(await original<typeof import("./switch")>()),
  keepGuest: session.keepGuest,
  restoreGuest: session.restoreGuest,
  saveIntent: session.saveIntent,
  signedInPlayerId: session.signedInPlayerId,
}));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  chooseStay,
  chooseSwitch,
  logInAndSwitch,
  registerSettle,
  type SignInSettle,
  signInToast,
  useSwitchDialog,
} from "./switch-store";
import { useSignIn } from "./use-sign-in";

const guest = { id: "guest-1", accessToken: "guest-access", refreshToken: "guest-refresh" };
let dialog: ReturnType<typeof useSwitchDialog> = { open: false };
function Probe() {
  dialog = useSwitchDialog();
  return null;
}
/** Reads the dialog state through the hook, as the mounted dialog would. */
const readDialog = () => {
  renderToStaticMarkup(createElement(Probe));
  return dialog;
};

function settleWith(progress: { points: number; digs: number }) {
  const settle: SignInSettle = {
    mergeGuest: vi.fn(async () => ({ merged: true, points: progress.points, items: 0 })),
    refresh: vi.fn(async () => "Kim"),
    readProgress: vi.fn(async () => progress),
    readPlayer: vi.fn(async () => ({ handle: "Kim", points: 100_000 })),
  };
  registerSettle(settle);
  return settle;
}

beforeEach(() => {
  vi.clearAllMocks();
  session.keepGuest.mockResolvedValue(guest);
  session.restoreGuest.mockResolvedValue({ ok: true });
  session.signedInPlayerId.mockResolvedValue("player-1");
  email.logInWithPassword.mockResolvedValue({ ok: true, guest });
});

describe("email log-in from a guest with progress", () => {
  it("asks before merging, then Switch merges the guest once", async () => {
    const settle = settleWith({ points: 40, digs: 1 });
    expect(await logInAndSwitch("player@example.com", "secret1")).toEqual({ ok: true });
    expect(settle.mergeGuest).not.toHaveBeenCalled();
    expect(session.saveIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "email",
        stage: "choosing",
        guest,
        playerId: "player-1",
      }),
    );
    await vi.waitFor(() =>
      expect(readDialog()).toMatchObject({
        open: true,
        stage: "choosing",
        player: { handle: "Kim", points: 100_000 },
        progress: { points: 40, digs: 1 },
      }),
    );

    await Promise.all([chooseSwitch(), chooseSwitch()]);
    expect(settle.mergeGuest).toHaveBeenCalledTimes(1);
    expect(settle.mergeGuest).toHaveBeenCalledWith("guest-access");
    expect(readDialog()).toEqual({ open: false });
    expect(toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest points and items came with you.",
    );
  });

  it("Stay a guest goes back to the guest and merges nothing", async () => {
    const settle = settleWith({ points: 40, digs: 1 });
    await logInAndSwitch("player@example.com", "secret1");
    await chooseStay();
    expect(session.restoreGuest).toHaveBeenCalledWith(guest);
    expect(settle.mergeGuest).not.toHaveBeenCalled();
    expect(readDialog()).toEqual({ open: false });
  });

  it("says plainly when the guest cannot come back", async () => {
    settleWith({ points: 40, digs: 1 });
    session.restoreGuest.mockResolvedValue({ ok: false, message: "guest_lost" });
    await logInAndSwitch("player@example.com", "secret1");
    await chooseStay();
    expect(toast.error).toHaveBeenCalledWith(
      "We couldn't bring back your guest progress. You are a new guest.",
    );
  });
});

describe("email log-in with nothing to bring along", () => {
  it("merges at once with no question", async () => {
    const settle = settleWith({ points: 0, digs: 0 });
    await logInAndSwitch("player@example.com", "secret1");
    expect(settle.mergeGuest).toHaveBeenCalledTimes(1);
    expect(readDialog()).toEqual({ open: false });
  });

  it("passes a failed log-in back to the form", async () => {
    settleWith({ points: 40, digs: 1 });
    email.logInWithPassword.mockResolvedValue({ ok: false, code: "bad_login" });
    expect(await logInAndSwitch("player@example.com", "nope123")).toEqual({
      ok: false,
      code: "bad_login",
    });
    expect(readDialog()).toEqual({ open: false });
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

  it("only names the player when a repeated merge moved nothing", () => {
    expect(
      signInToast(
        { kind: "merged", provider: "email", result: { merged: false, points: 0, items: 0 } },
        "Kim",
      ),
    ).toBe("Signed in as Kim.");
  });

  it("says the guest points stayed behind when the merge failed", () => {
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
