import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  useSyncExternalStore: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
  clearAuthReturn: vi.fn(),
  clearLinkAttempt: vi.fn(),
  settleAuthReturn: vi.fn(),
  logInWithPassword: vi.fn(),
  clearIntent: vi.fn(),
  finishSwitch: vi.fn(),
  keepGuest: vi.fn(),
  restoreGuest: vi.fn(),
  saveIntent: vi.fn(),
  settleSwitch: vi.fn(),
  signedInPlayerId: vi.fn(),
  startSwitch: vi.fn(),
  watchSwitch: vi.fn(),
}));

vi.mock("react", () => ({ useSyncExternalStore: m.useSyncExternalStore }));
vi.mock("sonner", () => ({ toast: m.toast }));
vi.mock("./client", () => ({
  clearAuthReturn: m.clearAuthReturn,
  clearLinkAttempt: m.clearLinkAttempt,
  settleAuthReturn: m.settleAuthReturn,
}));
vi.mock("./email", () => ({ logInWithPassword: m.logInWithPassword }));
vi.mock("./switch", () => ({
  clearIntent: m.clearIntent,
  finishSwitch: m.finishSwitch,
  keepGuest: m.keepGuest,
  restoreGuest: m.restoreGuest,
  saveIntent: m.saveIntent,
  settleSwitch: m.settleSwitch,
  signedInPlayerId: m.signedInPlayerId,
  startSwitch: m.startSwitch,
  watchSwitch: m.watchSwitch,
}));

type Store = typeof import("./switch-store");

let store: Store;
let subscribe: ((listener: () => void) => () => void) | undefined;
let settle: {
  mergeGuest: ReturnType<typeof vi.fn>;
  refresh: ReturnType<typeof vi.fn>;
  readProgress: ReturnType<typeof vi.fn>;
  readPlayer: ReturnType<typeof vi.fn>;
};

const guest = { id: "g1", accessToken: "guest-token", refreshToken: "guest-refresh" };

/** A switch intent waiting on the choice dialog, for the signed-in player `p1`. */
const choosing = (overrides: Record<string, unknown> = {}) => ({
  provider: "google",
  stage: "choosing",
  playerId: "p1",
  guest,
  progress: { points: 12, digs: 1 },
  at: 0,
  ...overrides,
});

/** Lets pending promise callbacks run. */
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
};

/** Opens the conflict dialog the way a link return with `conflict` does. */
async function openConflict(provider: "google" = "google") {
  m.settleAuthReturn.mockReturnValue({ kind: "conflict", provider });
  await store.settleOnce();
  await flush();
}

/** Opens the choice dialog the way a kept switch waiting on a choice does. */
async function openChoice(intent = choosing()) {
  m.settleSwitch.mockResolvedValue({ kind: "choose", intent });
  await store.settleOnce();
  await flush();
}

const dialog = () => store.useSwitchDialog();

beforeEach(async () => {
  vi.resetAllMocks();
  vi.resetModules();
  subscribe = undefined;
  m.useSyncExternalStore.mockImplementation((sub: typeof subscribe, read: () => unknown) => {
    subscribe = sub;
    return read();
  });
  vi.stubGlobal("window", {
    location: { href: "https://a.example/" },
    history: { state: null, replaceState: vi.fn() },
  });
  m.settleAuthReturn.mockReturnValue(null);
  m.settleSwitch.mockResolvedValue(null);
  m.keepGuest.mockResolvedValue(null);
  m.signedInPlayerId.mockResolvedValue(null);
  m.restoreGuest.mockResolvedValue({ ok: true });
  m.startSwitch.mockResolvedValue({ ok: true });
  m.finishSwitch.mockResolvedValue({ merged: true, points: 3, items: 0 });
  settle = {
    mergeGuest: vi.fn().mockResolvedValue({ merged: true, points: 3, items: 0 }),
    refresh: vi.fn().mockResolvedValue("Kim"),
    readProgress: vi.fn().mockResolvedValue({ points: 30, digs: 2 }),
    readPlayer: vi.fn().mockResolvedValue({ handle: "Kim", points: 500 }),
  };
  store = await import("./switch-store");
  store.registerSettle(settle as never);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useSwitchDialog", () => {
  it("starts closed", () => {
    expect(dialog()).toEqual({ open: false });
  });

  it("notifies a subscriber on each change and stops after unsubscribe", async () => {
    const listener = vi.fn();
    dialog();
    const unsubscribe = subscribe?.(listener);
    expect(unsubscribe).toBeTypeOf("function");

    await openConflict();
    expect(listener).toHaveBeenCalled();

    listener.mockClear();
    unsubscribe?.();
    await store.chooseStay();
    expect(listener).not.toHaveBeenCalled();
    expect(dialog()).toEqual({ open: false });
  });
});

describe("opening the dialog from a link return", () => {
  it("opens the conflict stage for the provider and fills in the guest's progress", async () => {
    await openConflict();
    expect(dialog()).toMatchObject({
      open: true,
      stage: "conflict",
      provider: "google",
      player: null,
      progress: { points: 30, digs: 2 },
      pending: false,
      error: null,
    });
    expect(settle.readProgress).toHaveBeenCalledOnce();
    expect(m.clearAuthReturn).toHaveBeenCalled();
    expect(m.watchSwitch).toHaveBeenCalledOnce();
  });

  it("keeps the conflict dialog open with no progress when the progress read fails", async () => {
    settle.readProgress.mockRejectedValue(new Error("read failed"));
    await openConflict();
    expect(dialog()).toMatchObject({ open: true, stage: "conflict", progress: null });
  });

  it("keeps the choice dialog open with no player when the player read fails", async () => {
    settle.readPlayer.mockRejectedValue(new Error("read failed"));
    await openChoice();
    expect(dialog()).toMatchObject({ open: true, stage: "choosing", player: null });
  });

  it("settles a link return only once per page load", async () => {
    await store.settleOnce();
    await store.settleOnce();
    expect(m.settleAuthReturn).toHaveBeenCalledOnce();
    expect(m.settleSwitch).toHaveBeenCalledOnce();
  });

  it("does nothing without a registered settle", async () => {
    vi.resetModules();
    const fresh = await import("./switch-store");
    await fresh.settleOnce();
    expect(m.settleSwitch).not.toHaveBeenCalled();
    expect(fresh.useSwitchDialog()).toEqual({ open: false });
  });

  it("shows the success toast for a link return that linked the guest", async () => {
    m.settleAuthReturn.mockReturnValue({ kind: "linked" });
    await store.settleOnce();
    expect(m.toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest progress came with you.",
    );
  });

  it("shows the error toast for a failed sign-in", async () => {
    m.settleAuthReturn.mockReturnValue({ kind: "failed" });
    await store.settleOnce();
    expect(m.toast.error).toHaveBeenCalledWith("Sign-in did not finish. Try again.");
  });

  it("opens the choice stage for a kept switch that is waiting on a choice", async () => {
    await openChoice();
    expect(dialog()).toMatchObject({
      open: true,
      stage: "choosing",
      provider: "google",
      progress: { points: 12, digs: 1 },
      player: { handle: "Kim", points: 500 },
    });
    expect(settle.readPlayer).toHaveBeenCalledOnce();
  });

  it("opens the unfinished stage when a trip came back without its nonce", async () => {
    m.settleSwitch.mockResolvedValue({
      kind: "unfinished",
      intent: choosing({ stage: "unfinished" }),
    });
    await store.settleOnce();
    await flush();
    expect(dialog()).toMatchObject({ open: true, stage: "unfinished" });
  });

  it("shows the switched toast when a kept switch finished on its own", async () => {
    m.settleSwitch.mockResolvedValue({
      kind: "switched",
      provider: "google",
      result: { merged: true, points: 5, items: 2 },
    });
    await store.settleOnce();
    expect(m.toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest points and items came with you.",
    );
  });

  it("shows the points-stayed-behind toast when a kept switch could not merge", async () => {
    m.settleSwitch.mockResolvedValue({ kind: "merge_failed", provider: "google" });
    await store.settleOnce();
    expect(m.toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest points stayed behind.",
    );
  });

  it("tells the player the guest was lost and refreshes the queries", async () => {
    m.settleSwitch.mockResolvedValue({ kind: "guest_lost" });
    await store.settleOnce();
    expect(settle.refresh).toHaveBeenCalled();
    expect(m.toast.error).toHaveBeenCalledWith(
      "We couldn't bring back your guest progress. You are a new guest.",
    );
  });
});

describe("the conflict stage", () => {
  it("starts the switch with a non-email provider and the guest's progress", async () => {
    await openConflict();
    await store.chooseSwitch();
    expect(m.startSwitch).toHaveBeenCalledWith("google", { points: 30, digs: 2 });
    expect(dialog()).toMatchObject({ open: true, pending: true, error: null });
  });

  it("shows an inline error and stops pending when the switch cannot start", async () => {
    await openConflict();
    m.startSwitch.mockResolvedValue({ ok: false, message: "network" });
    await store.chooseSwitch();
    expect(dialog()).toMatchObject({
      open: true,
      pending: false,
      error: "Could not open Google. Try again.",
    });
    expect(m.toast.error).not.toHaveBeenCalled();
  });

  it("ignores a second press while a choice is already pending", async () => {
    await openConflict();
    m.startSwitch.mockReturnValue(new Promise(() => undefined));
    void store.chooseSwitch();
    await flush();
    void store.chooseSwitch();
    await flush();
    expect(m.startSwitch).toHaveBeenCalledOnce();
  });

  it("closes the dialog and clears the link attempt on Stay as a guest", async () => {
    await openConflict();
    await store.chooseStay();
    expect(m.clearLinkAttempt).toHaveBeenCalledOnce();
    expect(m.restoreGuest).not.toHaveBeenCalled();
    expect(dialog()).toEqual({ open: false });
  });

  it("does nothing on a choose call when the dialog is closed", async () => {
    await store.chooseSwitch();
    expect(m.startSwitch).not.toHaveBeenCalled();
    expect(m.finishSwitch).not.toHaveBeenCalled();
  });
});

describe("the choosing stage", () => {
  it("merges the kept guest once, closes, and announces the points and items", async () => {
    await openChoice();
    m.finishSwitch.mockResolvedValue({ merged: true, points: 12, items: 1 });
    await store.chooseSwitch();
    expect(m.finishSwitch).toHaveBeenCalledWith(choosing(), settle.mergeGuest);
    expect(dialog()).toEqual({ open: false });
    expect(m.toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest points and items came with you.",
    );
  });

  it("says only who signed in when the merge moved nothing", async () => {
    await openChoice();
    m.finishSwitch.mockResolvedValue({ merged: false, points: 0, items: 0 });
    await store.chooseSwitch();
    expect(m.toast.success).toHaveBeenCalledWith("Signed in as Kim.");
  });

  it("warns that the guest points stayed behind when the merge throws", async () => {
    await openChoice();
    m.finishSwitch.mockRejectedValue(new Error("db down"));
    await store.chooseSwitch();
    expect(dialog()).toEqual({ open: false });
    expect(m.toast.success).toHaveBeenCalledWith(
      "Signed in as Kim. Your guest points stayed behind.",
    );
  });

  it("falls back to 'your player' when the refetch returns no handle", async () => {
    await openChoice();
    settle.refresh.mockResolvedValue(null);
    await store.chooseSwitch();
    expect(m.toast.success).toHaveBeenCalledWith(
      "Signed in as your player. Your guest points and items came with you.",
    );
  });

  it("keeps the guest and closes on Stay a guest, then announces it", async () => {
    await openChoice();
    await store.chooseStay();
    expect(m.restoreGuest).toHaveBeenCalledWith(guest);
    expect(m.clearIntent).toHaveBeenCalled();
    expect(dialog()).toEqual({ open: false });
    expect(m.toast.success).toHaveBeenCalledWith(
      "Still playing as a guest. Your progress stays here.",
    );
  });

  it("says the guest progress was lost when the guest cannot come back", async () => {
    await openChoice();
    m.restoreGuest.mockResolvedValue({ ok: false, message: "guest_lost" });
    await store.chooseStay();
    expect(m.toast.error).toHaveBeenCalledWith(
      "We couldn't bring back your guest progress. You are a new guest.",
    );
  });
});

describe("logInAndSwitch", () => {
  const guestProgress = { points: 12, digs: 1 };

  it("returns the failure from the log-in and opens nothing", async () => {
    m.logInWithPassword.mockResolvedValue({ ok: false, code: "bad_login" });
    await expect(store.logInAndSwitch("kim@example.com", "wrong1")).resolves.toEqual({
      ok: false,
      code: "bad_login",
    });
    expect(dialog()).toEqual({ open: false });
  });

  it("just logs in when no account menu is registered", async () => {
    vi.resetModules();
    const fresh = await import("./switch-store");
    m.logInWithPassword.mockResolvedValue({ ok: true, guest: null });
    await expect(fresh.logInAndSwitch("kim@example.com", "secret1")).resolves.toEqual({ ok: true });
    expect(m.keepGuest).not.toHaveBeenCalled();
  });

  it("announces the sign-in when there was no guest to bring along", async () => {
    m.logInWithPassword.mockResolvedValue({ ok: true, guest: null });
    await expect(store.logInAndSwitch("kim@example.com", "secret1")).resolves.toEqual({ ok: true });
    expect(m.toast.success).toHaveBeenCalledWith("Signed in as Kim.");
    expect(m.saveIntent).not.toHaveBeenCalled();
  });

  it("merges at once with no question when the guest has no progress", async () => {
    m.keepGuest.mockResolvedValue(guest);
    settle.readProgress.mockResolvedValue({ points: 0, digs: 0 });
    m.logInWithPassword.mockResolvedValue({ ok: true, guest });
    m.signedInPlayerId.mockResolvedValue("p1");
    await expect(store.logInAndSwitch("kim@example.com", "secret1")).resolves.toEqual({ ok: true });
    expect(m.finishSwitch).toHaveBeenCalledWith(
      {
        provider: "email",
        stage: "choosing",
        playerId: "p1",
        guest,
        progress: { points: 0, digs: 0 },
        at: expect.any(Number),
      },
      settle.mergeGuest,
    );
    expect(m.saveIntent).not.toHaveBeenCalled();
    expect(dialog()).toEqual({ open: false });
  });

  it("asks before merging when the guest has progress", async () => {
    m.keepGuest.mockResolvedValue(guest);
    settle.readProgress.mockResolvedValue(guestProgress);
    m.logInWithPassword.mockResolvedValue({ ok: true, guest });
    m.signedInPlayerId.mockResolvedValue("p1");
    await expect(store.logInAndSwitch("kim@example.com", "secret1")).resolves.toEqual({ ok: true });
    await flush();
    expect(m.saveIntent).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "email", stage: "choosing", playerId: "p1" }),
    );
    expect(m.finishSwitch).not.toHaveBeenCalled();
    expect(dialog()).toMatchObject({ open: true, stage: "choosing", provider: "email" });
  });

  it("treats a failed progress read as no progress and merges at once", async () => {
    m.keepGuest.mockResolvedValue(guest);
    settle.readProgress.mockRejectedValue(new Error("read failed"));
    m.logInWithPassword.mockResolvedValue({ ok: true, guest });
    m.signedInPlayerId.mockResolvedValue("p1");
    await store.logInAndSwitch("kim@example.com", "secret1");
    expect(m.finishSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ progress: { points: 0, digs: 0 } }),
      settle.mergeGuest,
    );
  });

  it("announces the sign-in when the player id cannot be read after a guest log-in", async () => {
    m.keepGuest.mockResolvedValue(guest);
    m.logInWithPassword.mockResolvedValue({ ok: true, guest });
    m.signedInPlayerId.mockResolvedValue(null);
    await store.logInAndSwitch("kim@example.com", "secret1");
    expect(m.toast.success).toHaveBeenCalledWith("Signed in as Kim.");
    expect(m.finishSwitch).not.toHaveBeenCalled();
  });
});

describe("signInToast", () => {
  it("words each outcome, and returns null for a kind that needs no message", () => {
    expect(store.signInToast({ kind: "linked", provider: "google" }, "Kim")).toBe(
      "Signed in as Kim. Your guest progress came with you.",
    );
    expect(
      store.signInToast(
        { kind: "merged", provider: "google", result: { merged: false, points: 0, items: 0 } },
        null,
      ),
    ).toBe("Signed in as your player.");
    expect(store.signInToast({ kind: "merge_failed", provider: "google" }, "Kim")).toBe(
      "Signed in as Kim. Your guest points stayed behind.",
    );
    expect(store.signInToast({ kind: "failed" }, "Kim")).toBe("Sign-in did not finish. Try again.");
    expect(store.signInToast(null, "Kim")).toBeNull();
  });
});

describe("edge paths", () => {
  it("ignores a progress read that finishes after the dialog closed", async () => {
    let finish: (value: { points: number; digs: number }) => void = () => undefined;
    settle.readProgress.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    await openConflict();
    await store.chooseStay();
    finish({ points: 9, digs: 0 });
    await flush();
    expect(dialog()).toEqual({ open: false });
  });

  it("starts the switch with zero progress when the progress read failed", async () => {
    settle.readProgress.mockRejectedValue(new Error("read failed"));
    await openConflict();
    await store.chooseSwitch();
    expect(m.startSwitch).toHaveBeenCalledWith("google", { points: 0, digs: 0 });
  });

  it("does nothing on Stay a guest while the dialog is closed", async () => {
    await store.chooseStay();
    expect(m.restoreGuest).not.toHaveBeenCalled();
    expect(m.clearIntent).not.toHaveBeenCalled();
    expect(m.toast.success).not.toHaveBeenCalled();
  });

  it("ignores a second Stay a guest press while the first is still restoring", async () => {
    await openChoice();
    m.restoreGuest.mockReturnValue(new Promise(() => undefined));
    void store.chooseStay();
    await flush();
    await store.chooseStay();
    expect(m.restoreGuest).toHaveBeenCalledOnce();
  });

  it("says 'your player' after a guest log-in when the refetch returns no handle", async () => {
    m.logInWithPassword.mockResolvedValue({ ok: true, guest: null });
    settle.refresh.mockResolvedValue(null);
    await store.logInAndSwitch("kim@example.com", "secret1");
    expect(m.toast.success).toHaveBeenCalledWith("Signed in as your player.");
  });
});
