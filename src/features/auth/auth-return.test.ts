import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  linkIdentity: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: supabase.createClient }));
vi.mock("~/shared/config/env", () => ({
  env: { NEXT_PUBLIC_SUPABASE_URL: "https://p.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" },
}));

import {
  clearAuthReturn,
  linkProvider,
  readAuthReturn,
  settleAuthReturn,
  signInWithProvider,
  signOut,
  takeGuestMergeToken,
} from "./client";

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

let store: Storage;
let replaceState: ReturnType<typeof vi.fn>;

function stubWindow(href: string) {
  store = memoryStorage();
  replaceState = vi.fn();
  vi.stubGlobal("window", {
    sessionStorage: store,
    location: { href },
    history: { state: null, replaceState },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  supabase.createClient.mockReturnValue({ auth: supabase });
  stubWindow("https://a.example/shop");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const at = (path: string) => new URL(`https://a.example${path}`);

describe("readAuthReturn", () => {
  it("is null with no stored attempt", () => {
    expect(readAuthReturn(at("/?error_code=identity_already_exists"), null)).toBeNull();
  });

  it("reads an identity conflict from the query", () => {
    expect(readAuthReturn(at("/?error=x&error_code=identity_already_exists"), "google")).toEqual({
      kind: "conflict",
      provider: "google",
    });
  });

  it("reads an identity conflict from the hash", () => {
    expect(
      readAuthReturn(at("/#error=server_error&error_code=identity_already_exists"), "discord"),
    ).toEqual({ kind: "conflict", provider: "discord" });
  });

  it("treats any other error or error code as failed", () => {
    expect(readAuthReturn(at("/?error=access_denied"), "google")).toEqual({ kind: "failed" });
    expect(readAuthReturn(at("/#error_code=bad_oauth_state"), "google")).toEqual({
      kind: "failed",
    });
  });

  it("is linked with a stored attempt and no error parameter", () => {
    expect(readAuthReturn(at("/shop?scenario=guest"), "discord")).toEqual({
      kind: "linked",
      provider: "discord",
    });
  });

  it("is always null when no attempt is stored", () => {
    const key = fc.constantFrom("error", "error_code", "error_description", "code", "x");
    fc.assert(
      fc.property(
        fc.array(fc.tuple(key, fc.string()), { maxLength: 4 }),
        fc.boolean(),
        (pairs, inHash) => {
          const query = new URLSearchParams(pairs).toString();
          const url = at(inHash ? `/#${query}` : `/?${query}`);
          expect(readAuthReturn(url, null)).toBeNull();
        },
      ),
    );
  });
});

describe("clearAuthReturn", () => {
  it("removes the error parameters and keeps the rest", () => {
    stubWindow("https://a.example/shop?scenario=guest&error=x&error_code=y#error_description=z");
    clearAuthReturn();
    expect(replaceState).toHaveBeenCalledWith(null, "", "https://a.example/shop?scenario=guest");
  });

  it("leaves a clean address alone", () => {
    clearAuthReturn();
    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe("sign-in attempts", () => {
  it("linkProvider remembers the attempted provider", async () => {
    supabase.linkIdentity.mockResolvedValue({ data: {}, error: null });
    await linkProvider("discord");
    expect(store.getItem("oddsketch-link-attempt")).toBe("discord");
  });

  it("linkProvider forgets the attempt when it fails before the redirect", async () => {
    supabase.linkIdentity.mockResolvedValue({ data: null, error: { message: "nope" } });
    expect(await linkProvider("google")).toEqual({ ok: false, message: "nope" });
    expect(store.getItem("oddsketch-link-attempt")).toBeNull();
  });

  it("signInWithProvider keeps the guest token, then signs in with OAuth", async () => {
    supabase.getSession.mockResolvedValue({
      data: { session: { access_token: "guest-token" } },
      error: null,
    });
    supabase.signInWithOAuth.mockImplementation(async () => {
      expect(store.getItem("oddsketch-guest-merge")).toBe("guest-token");
      return { data: {}, error: null };
    });
    expect(await signInWithProvider("google")).toEqual({ ok: true });
    expect(supabase.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "https://a.example/shop" },
    });
    expect(store.getItem("oddsketch-link-attempt")).toBe("google");
  });

  it("signInWithProvider drops the kept token when the redirect cannot start", async () => {
    supabase.getSession.mockResolvedValue({
      data: { session: { access_token: "guest-token" } },
      error: null,
    });
    supabase.signInWithOAuth.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await signInWithProvider("discord")).toEqual({ ok: false, message: "down" });
    expect(takeGuestMergeToken()).toBeNull();
  });

  it("takeGuestMergeToken returns the token once", () => {
    store.setItem("oddsketch-guest-merge", "t");
    expect(takeGuestMergeToken()).toBe("t");
    expect(takeGuestMergeToken()).toBeNull();
  });

  it("signOut signs out locally and starts a new guest session", async () => {
    supabase.signOut.mockResolvedValue({ error: null });
    supabase.getSession.mockResolvedValue({ data: { session: null }, error: null });
    supabase.signInAnonymously.mockResolvedValue({ data: {}, error: null });
    expect(await signOut()).toEqual({ ok: true });
    expect(supabase.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("signOut reports a failure and starts no guest session", async () => {
    supabase.signOut.mockResolvedValue({ error: { message: "offline" } });
    expect(await signOut()).toEqual({ ok: false, message: "offline" });
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
  });
});

describe("settleAuthReturn", () => {
  const merged = { merged: true, points: 120, items: 2 };

  function attempt(provider: "google" | "discord", token: string | null) {
    store.setItem("oddsketch-link-attempt", provider);
    if (token) store.setItem("oddsketch-guest-merge", token);
  }

  it("merges once on a linked return with a kept token", async () => {
    attempt("google", "guest-token");
    const mergeGuest = vi.fn().mockResolvedValue(merged);
    expect(await settleAuthReturn(at("/shop"), mergeGuest)).toEqual({
      kind: "merged",
      provider: "google",
      result: merged,
    });
    expect(mergeGuest).toHaveBeenCalledTimes(1);
    expect(mergeGuest).toHaveBeenCalledWith("guest-token");
  });

  it("reports a merge that moved nothing or failed", async () => {
    attempt("google", "t1");
    const none = vi.fn().mockResolvedValue({ merged: false, points: 0, items: 0 });
    expect(await settleAuthReturn(at("/"), none)).toEqual({
      kind: "merge_failed",
      provider: "google",
    });
    attempt("discord", "t2");
    const broken = vi.fn().mockRejectedValue(new Error("guest_token_invalid"));
    expect(await settleAuthReturn(at("/"), broken)).toEqual({
      kind: "merge_failed",
      provider: "discord",
    });
  });

  it("is a plain link with no kept token, and never calls the merge", async () => {
    attempt("discord", null);
    const mergeGuest = vi.fn();
    expect(await settleAuthReturn(at("/"), mergeGuest)).toEqual({
      kind: "linked",
      provider: "discord",
    });
    expect(mergeGuest).not.toHaveBeenCalled();
  });

  it.each([
    ["linked", "/"],
    ["conflict", "/?error_code=identity_already_exists"],
    ["failed", "/?error=access_denied"],
  ])("removes the kept token and the attempt on a %s return", async (_kind, path) => {
    attempt("google", "guest-token");
    await settleAuthReturn(at(path), vi.fn().mockResolvedValue(merged));
    expect(store.getItem("oddsketch-guest-merge")).toBeNull();
    expect(store.getItem("oddsketch-link-attempt")).toBeNull();
  });

  it("does nothing when no sign-in was started", async () => {
    const mergeGuest = vi.fn();
    expect(await settleAuthReturn(at("/?error=x"), mergeGuest)).toBeNull();
    expect(mergeGuest).not.toHaveBeenCalled();
  });
});
