import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  linkIdentity: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: supabase.createClient }));
vi.mock("~/shared/config/env", () => ({
  env: { NEXT_PUBLIC_SUPABASE_URL: "https://p.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" },
}));

import { clearAuthReturn, linkProvider, readAuthReturn, settleAuthReturn, signOut } from "./client";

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
      readAuthReturn(at("/#error=server_error&error_code=identity_already_exists"), "google"),
    ).toEqual({ kind: "conflict", provider: "google" });
  });

  it("treats any other error or error code as failed", () => {
    expect(readAuthReturn(at("/?error=access_denied"), "google")).toEqual({ kind: "failed" });
    expect(readAuthReturn(at("/#error_code=bad_oauth_state"), "google")).toEqual({
      kind: "failed",
    });
  });

  it("is linked with a stored attempt and no error parameter", () => {
    expect(readAuthReturn(at("/shop?scenario=guest"), "google")).toEqual({
      kind: "linked",
      provider: "google",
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
    await linkProvider("google");
    expect(store.getItem("oddsketch-link-attempt")).toBe("google");
  });

  it("linkProvider forgets the attempt when it fails before the redirect", async () => {
    supabase.linkIdentity.mockResolvedValue({ data: null, error: { message: "nope" } });
    expect(await linkProvider("google")).toEqual({ ok: false, message: "nope" });
    expect(store.getItem("oddsketch-link-attempt")).toBeNull();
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
  it.each([
    ["linked", "/", { kind: "linked", provider: "google" }],
    ["conflict", "/?error_code=identity_already_exists", { kind: "conflict", provider: "google" }],
    ["failed", "/?error=access_denied", { kind: "failed" }],
  ])("reads a %s return and forgets the attempt", (_kind, path, expected) => {
    store.setItem("oddsketch-link-attempt", "google");
    expect(settleAuthReturn(at(path))).toEqual(expected);
    expect(store.getItem("oddsketch-link-attempt")).toBeNull();
  });

  it("does nothing when no sign-in was started", () => {
    expect(settleAuthReturn(at("/?error=x"))).toBeNull();
  });
});
