import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSession: vi.fn(),
  setSession: vi.fn(),
  signInAnonymously: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  adminSignOut: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: supabase.createClient }));
vi.mock("~/shared/config/env", () => ({
  env: { NEXT_PUBLIC_SUPABASE_URL: "https://p.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" },
}));

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

let local: Storage;

/** A page load: the same browser storage, a fresh copy of the module, as after the OAuth redirect. */
async function pageLoad(href = "https://a.example/daily") {
  vi.stubGlobal("window", {
    localStorage: local,
    sessionStorage: memoryStorage(),
    location: { href, origin: "https://a.example" },
    history: { state: null, replaceState: vi.fn() },
  });
  vi.resetModules();
  return import("./switch");
}

const guestSession = {
  access_token: "guest-access",
  refresh_token: "guest-refresh",
  user: { id: "guest-1", is_anonymous: true },
};
const playerSession = {
  access_token: "player-access",
  refresh_token: "player-refresh",
  user: { id: "player-1", is_anonymous: false },
};
const signedIn = (session: unknown) =>
  supabase.getSession.mockResolvedValue({ data: { session }, error: null });

const merged = { merged: true, points: 40, items: 0 };
const progress = { points: 40, digs: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  local = memoryStorage();
  supabase.createClient.mockReturnValue({
    auth: { ...supabase, admin: { signOut: supabase.adminSignOut } },
  });
  supabase.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
  supabase.setSession.mockResolvedValue({ data: {}, error: null });
  supabase.signOut.mockResolvedValue({ error: null });
  supabase.adminSignOut.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the Google switch across the OAuth redirect", () => {
  it("keeps the guest before the trip and merges once on return", async () => {
    signedIn(guestSession);
    const before = await pageLoad("https://a.example/daily?x=1");
    expect(await before.startSwitch("google", progress)).toEqual({ ok: true });
    expect(supabase.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "https://a.example/daily?x=1" },
    });

    signedIn(playerSession);
    const after = await pageLoad();
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    expect(await after.settleSwitch(mergeGuest)).toEqual({
      kind: "switched",
      provider: "google",
      result: merged,
    });
    expect(mergeGuest).toHaveBeenCalledTimes(1);
    expect(mergeGuest).toHaveBeenCalledWith("guest-access");
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
    expect(supabase.signOut).not.toHaveBeenCalled();
  });

  it("never merges twice: a reload after the merge finds nothing to finish", async () => {
    signedIn(guestSession);
    await (await pageLoad()).startSwitch("google", progress);
    signedIn(playerSession);
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    await (await pageLoad()).settleSwitch(mergeGuest);
    expect(await (await pageLoad()).settleSwitch(mergeGuest)).toBeNull();
    expect(mergeGuest).toHaveBeenCalledTimes(1);
  });

  it("shares one merge between a double click and a second caller", async () => {
    signedIn(guestSession);
    const mod = await pageLoad();
    await mod.startSwitch("google", progress);
    const intent = mod.readIntent();
    if (!intent) throw new Error("no intent");
    let resolve: (value: typeof merged) => void = () => {};
    const mergeGuest = vi.fn(() => new Promise<typeof merged>((r) => (resolve = r)));
    const one = mod.finishSwitch(intent, mergeGuest);
    const two = mod.finishSwitch(intent, mergeGuest);
    resolve(merged);
    expect(await Promise.all([one, two])).toEqual([merged, merged]);
    expect(mergeGuest).toHaveBeenCalledTimes(1);
  });

  it("goes back to the kept guest, never signed out, when the trip returns with no session", async () => {
    signedIn(guestSession);
    await (await pageLoad()).startSwitch("google", progress);
    signedIn(null);
    const mergeGuest = vi.fn();
    expect(await (await pageLoad()).settleSwitch(mergeGuest)).toEqual({ kind: "failed" });
    expect(supabase.setSession).toHaveBeenCalledWith({
      access_token: "guest-access",
      refresh_token: "guest-refresh",
    });
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
  });

  it("stays the guest when the trip was cancelled at Google", async () => {
    signedIn(guestSession);
    await (await pageLoad()).startSwitch("google", progress);
    const mergeGuest = vi.fn();
    expect(
      await (await pageLoad("https://a.example/#error=access_denied")).settleSwitch(mergeGuest),
    ).toEqual({
      kind: "failed",
    });
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(supabase.setSession).not.toHaveBeenCalled();
  });

  it("forgets the intent when the redirect cannot start", async () => {
    signedIn(guestSession);
    supabase.signInWithOAuth.mockResolvedValue({ data: null, error: { message: "down" } });
    const mod = await pageLoad();
    expect(await mod.startSwitch("google", progress)).toEqual({ ok: false, message: "down" });
    expect(mod.readIntent()).toBeNull();
  });

  it("reports a merge the server refused", async () => {
    signedIn(guestSession);
    await (await pageLoad()).startSwitch("google", progress);
    signedIn(playerSession);
    const mergeGuest = vi.fn().mockRejectedValue(new Error("guest_token_invalid"));
    expect(await (await pageLoad()).settleSwitch(mergeGuest)).toEqual({
      kind: "merge_failed",
      provider: "google",
    });
  });
});

describe("a pending choice", () => {
  it("asks again after a reload while signed in to the other account", async () => {
    const mod = await pageLoad();
    const intent = {
      provider: "email" as const,
      stage: "choosing" as const,
      guest: { id: "guest-1", accessToken: "guest-access", refreshToken: "guest-refresh" },
      progress,
      at: Date.now(),
    };
    mod.saveIntent(intent);
    signedIn(playerSession);
    const mergeGuest = vi.fn();
    expect(await (await pageLoad()).settleSwitch(mergeGuest)).toEqual({ kind: "choose", intent });
    expect(mergeGuest).not.toHaveBeenCalled();
  });

  it("Stay a guest restores the guest and signs this device out of the other account", async () => {
    signedIn(playerSession);
    const mod = await pageLoad();
    expect(
      await mod.restoreGuest({
        id: "guest-1",
        accessToken: "guest-access",
        refreshToken: "guest-refresh",
      }),
    ).toEqual({ ok: true });
    expect(supabase.setSession).toHaveBeenCalledWith({
      access_token: "guest-access",
      refresh_token: "guest-refresh",
    });
    expect(supabase.adminSignOut).toHaveBeenCalledWith("player-access", "local");
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
  });
});

describe("parseIntent", () => {
  const good = {
    provider: "google",
    stage: "switching",
    guest: { id: "g", accessToken: "a", refreshToken: "r" },
    progress: { points: 1, digs: 0 },
    at: 1_000,
  };

  it("reads a well-formed, fresh intent", async () => {
    const { parseIntent } = await pageLoad();
    expect(parseIntent(JSON.stringify(good), 2_000)).toEqual(good);
  });

  it.each([
    ["not JSON", "{"],
    ["a wrong provider", JSON.stringify({ ...good, provider: "discord" })],
    ["a string count", JSON.stringify({ ...good, progress: { points: "1", digs: 0 } })],
    ["a boolean count", JSON.stringify({ ...good, progress: { points: true, digs: 0 } })],
    ["no refresh token", JSON.stringify({ ...good, guest: { id: "g", accessToken: "a" } })],
  ])("rejects %s", async (_name, raw) => {
    const { parseIntent } = await pageLoad();
    expect(parseIntent(raw, 2_000)).toBeNull();
  });

  it("rejects a stale intent", async () => {
    const { parseIntent } = await pageLoad();
    expect(parseIntent(JSON.stringify(good), 1_000 + 31 * 60 * 1000)).toBeNull();
  });
});
