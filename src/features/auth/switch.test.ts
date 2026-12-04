import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSession: vi.fn(),
  setSession: vi.fn(),
  signInAnonymously: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  adminSignOut: vi.fn(),
  onAuthStateChange: vi.fn(),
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
let replaceState: ReturnType<typeof vi.fn>;

/** A page load: the same browser storage, a fresh copy of the module, as after the OAuth redirect. */
async function pageLoad(href = "https://a.example/daily") {
  replaceState = vi.fn();
  vi.stubGlobal("window", {
    localStorage: local,
    sessionStorage: memoryStorage(),
    location: { href, origin: "https://a.example" },
    history: { state: null, replaceState },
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

/** Starts the Google trip as the guest and returns the URL the provider sends the player back to. */
async function startTrip(from = "https://a.example/daily?x=1"): Promise<string> {
  signedIn(guestSession);
  const mod = await pageLoad(from);
  expect(await mod.startSwitch("google", progress)).toEqual({ ok: true });
  const call = supabase.signInWithOAuth.mock.calls.at(-1)?.[0] as {
    options: { redirectTo: string };
  };
  return call.options.redirectTo;
}

type AuthListener = (event: string, session: unknown) => void;
const authListener = (): AuthListener => {
  const listener = supabase.onAuthStateChange.mock.calls.at(-1)?.[0] as AuthListener | undefined;
  if (!listener) throw new Error("no auth listener");
  return listener;
};

beforeEach(() => {
  vi.clearAllMocks();
  local = memoryStorage();
  supabase.createClient.mockReturnValue({
    auth: { ...supabase, admin: { signOut: supabase.adminSignOut } },
  });
  supabase.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
  supabase.setSession.mockResolvedValue({ data: {}, error: null });
  supabase.signOut.mockResolvedValue({ error: null });
  supabase.signInAnonymously.mockResolvedValue({ data: {}, error: null });
  supabase.adminSignOut.mockResolvedValue({ error: null });
  supabase.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the Google switch across the OAuth redirect", () => {
  it("returns to the same page with a nonce for this trip, then merges once", async () => {
    const back = await startTrip();
    const url = new URL(back);
    expect(`${url.origin}${url.pathname}`).toBe("https://a.example/daily");
    expect(url.searchParams.get("x")).toBe("1");
    expect(url.searchParams.get("switch")).toMatch(/^[\w-]{16,}$/);

    signedIn(playerSession);
    const after = await pageLoad(back);
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    expect(await after.settleSwitch(mergeGuest)).toEqual({
      kind: "switched",
      provider: "google",
      result: merged,
    });
    expect(mergeGuest).toHaveBeenCalledTimes(1);
    expect(mergeGuest).toHaveBeenCalledWith("guest-access");
    expect(replaceState).toHaveBeenCalledWith(null, "", "https://a.example/daily?x=1");
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
    expect(supabase.signOut).not.toHaveBeenCalled();
  });

  it("never merges on a page load that is not this trip's return", async () => {
    await startTrip();
    signedIn(playerSession);
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    const other = await pageLoad("https://a.example/daily?switch=someone-elses-nonce-0000");
    expect(await other.settleSwitch(mergeGuest)).toBeNull();
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(other.readIntent()).toBeNull();
  });

  it("asks before finishing when the return lost its nonce but a player is signed in", async () => {
    await startTrip();
    signedIn(playerSession);
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    const lost = await pageLoad("https://a.example/daily?x=1");
    const settled = await lost.settleSwitch(mergeGuest);
    expect(settled).toMatchObject({
      kind: "unfinished",
      intent: { stage: "unfinished", playerId: "player-1", guest: { id: "guest-1" } },
    });
    expect(mergeGuest).not.toHaveBeenCalled();

    // A reload asks again: the intent stays until its time runs out.
    const again = await pageLoad("https://a.example/daily");
    expect(await again.settleSwitch(mergeGuest)).toMatchObject({ kind: "unfinished" });
    const intent = again.readIntent();
    if (!intent) throw new Error("intent was dropped");
    expect(await again.finishSwitch(intent, mergeGuest)).toEqual(merged);
    expect(mergeGuest).toHaveBeenCalledTimes(1);
    expect(mergeGuest).toHaveBeenCalledWith("guest-access");
  });

  it("goes back to the guest when the return lost its nonce and there is no session", async () => {
    await startTrip();
    signedIn(null);
    const mergeGuest = vi.fn();
    expect(await (await pageLoad()).settleSwitch(mergeGuest)).toEqual({ kind: "failed" });
    expect(supabase.setSession).toHaveBeenCalledWith({
      access_token: "guest-access",
      refresh_token: "guest-refresh",
    });
    expect(mergeGuest).not.toHaveBeenCalled();
  });

  it("keeps the intent while the guest is still the session and the trip may yet return", async () => {
    await startTrip();
    signedIn(guestSession);
    const mod = await pageLoad();
    expect(await mod.settleSwitch(vi.fn())).toBeNull();
    expect(mod.readIntent()?.stage).toBe("switching");
  });

  it("never merges twice: a reload after the merge finds nothing to finish", async () => {
    const back = await startTrip();
    signedIn(playerSession);
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    await (await pageLoad(back)).settleSwitch(mergeGuest);
    expect(await (await pageLoad(back)).settleSwitch(mergeGuest)).toBeNull();
    expect(mergeGuest).toHaveBeenCalledTimes(1);
  });

  it("shares one merge between a double click and a second caller", async () => {
    await startTrip();
    const mod = await pageLoad();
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
    const back = await startTrip();
    signedIn(null);
    const mergeGuest = vi.fn();
    expect(await (await pageLoad(back)).settleSwitch(mergeGuest)).toEqual({ kind: "failed" });
    expect(supabase.setSession).toHaveBeenCalledWith({
      access_token: "guest-access",
      refresh_token: "guest-refresh",
    });
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
  });

  it("says the guest progress is lost when the kept guest cannot come back", async () => {
    const back = await startTrip();
    signedIn(null);
    supabase.setSession.mockResolvedValue({
      data: {},
      error: { message: "Invalid Refresh Token" },
    });
    expect(await (await pageLoad(back)).settleSwitch(vi.fn())).toEqual({ kind: "guest_lost" });
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("stays the guest when the trip was cancelled at Google", async () => {
    const back = await startTrip();
    const mergeGuest = vi.fn();
    expect(await (await pageLoad(`${back}#error=access_denied`)).settleSwitch(mergeGuest)).toEqual({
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
    const back = await startTrip();
    signedIn(playerSession);
    const mergeGuest = vi.fn().mockRejectedValue(new Error("guest_token_invalid"));
    expect(await (await pageLoad(back)).settleSwitch(mergeGuest)).toEqual({
      kind: "merge_failed",
      provider: "google",
    });
  });
});

describe("watching a pending switch", () => {
  it("forgets the intent on a sign-out", async () => {
    await startTrip();
    const mod = await pageLoad();
    mod.watchSwitch();
    authListener()("SIGNED_OUT", null);
    expect(mod.readIntent()).toBeNull();
  });

  it("forgets a pending trip on a sign-in the trip did not start", async () => {
    await startTrip();
    const mod = await pageLoad();
    mod.watchSwitch();
    authListener()("SIGNED_IN", { ...playerSession, user: { id: "someone", is_anonymous: false } });
    expect(mod.readIntent()).toBeNull();
  });

  it("keeps the latest guest session when supabase-js refreshes it", async () => {
    await startTrip();
    const mod = await pageLoad();
    mod.watchSwitch();
    authListener()("TOKEN_REFRESHED", {
      access_token: "guest-access-2",
      refresh_token: "guest-refresh-2",
      user: { id: "guest-1", is_anonymous: true },
    });
    expect(mod.readIntent()?.guest).toEqual({
      id: "guest-1",
      accessToken: "guest-access-2",
      refreshToken: "guest-refresh-2",
    });
  });

  it("keeps a pending choice while the chosen player's session refreshes", async () => {
    const mod = await pageLoad();
    mod.saveIntent({
      provider: "email",
      stage: "choosing",
      guest: { id: "guest-1", accessToken: "guest-access", refreshToken: "guest-refresh" },
      progress,
      playerId: "player-1",
      at: Date.now(),
    });
    mod.watchSwitch();
    authListener()("TOKEN_REFRESHED", playerSession);
    authListener()("SIGNED_IN", playerSession);
    expect(mod.readIntent()?.stage).toBe("choosing");
    authListener()("SIGNED_IN", { ...playerSession, user: { id: "other", is_anonymous: false } });
    expect(mod.readIntent()).toBeNull();
  });
});

describe("a pending choice", () => {
  const intent = {
    provider: "email" as const,
    stage: "choosing" as const,
    guest: { id: "guest-1", accessToken: "guest-access", refreshToken: "guest-refresh" },
    progress,
    playerId: "player-1",
    at: Date.now(),
  };

  it("asks again after a reload while signed in to the other account", async () => {
    const mod = await pageLoad();
    mod.saveIntent(intent);
    signedIn(playerSession);
    const mergeGuest = vi.fn();
    expect(await (await pageLoad()).settleSwitch(mergeGuest)).toEqual({ kind: "choose", intent });
    expect(mergeGuest).not.toHaveBeenCalled();
  });

  it("Stay a guest restores the guest and signs this device out of the other account", async () => {
    signedIn(playerSession);
    const mod = await pageLoad();
    expect(await mod.restoreGuest(intent.guest)).toEqual({ ok: true });
    expect(supabase.setSession).toHaveBeenCalledWith({
      access_token: "guest-access",
      refresh_token: "guest-refresh",
    });
    expect(supabase.adminSignOut).toHaveBeenCalledWith("player-access", "local");
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
  });

  it("reports a guest that cannot come back, and still leaves a guest session", async () => {
    signedIn(playerSession);
    supabase.setSession.mockResolvedValue({
      data: {},
      error: { message: "Invalid Refresh Token" },
    });
    supabase.signOut.mockImplementation(async () => {
      signedIn(null);
      return { error: null };
    });
    const mod = await pageLoad();
    expect(await mod.restoreGuest(intent.guest)).toEqual({ ok: false, message: "guest_lost" });
    expect(supabase.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });
});

describe("parseIntent", () => {
  const good = {
    provider: "google",
    stage: "switching",
    guest: { id: "g", accessToken: "a", refreshToken: "r" },
    progress: { points: 1, digs: 0 },
    nonce: "n0nce-n0nce-n0nce-1",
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
    ["a trip with no nonce", JSON.stringify({ ...good, nonce: undefined })],
  ])("rejects %s", async (_name, raw) => {
    const { parseIntent } = await pageLoad();
    expect(parseIntent(raw, 2_000)).toBeNull();
  });

  it("rejects an intent older than ten minutes", async () => {
    const { parseIntent } = await pageLoad();
    expect(parseIntent(JSON.stringify(good), 1_000 + 9 * 60 * 1000)).toEqual(good);
    expect(parseIntent(JSON.stringify(good), 1_000 + 11 * 60 * 1000)).toBeNull();
  });
});
