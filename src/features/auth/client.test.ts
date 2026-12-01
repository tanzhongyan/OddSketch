import { beforeEach, describe, expect, it, vi } from "vitest";

const supabase = vi.hoisted(() => ({
  createClient: vi.fn(),
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  linkIdentity: vi.fn(),
}));

const envMock = vi.hoisted(() => ({
  NEXT_PUBLIC_SUPABASE_URL: "https://project.supabase.co" as string | undefined,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key" as string | undefined,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: supabase.createClient,
}));
vi.mock("~/shared/config/env", () => ({ env: envMock }));

import * as authModule from "./client";
import {
  ensureGuestSession,
  getAccessToken,
  getSupabaseBrowserClient,
  linkProvider,
} from "./client";
import * as barrelModule from "./index";

describe("browser auth functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    envMock.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    envMock.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    supabase.createClient.mockReturnValue({
      auth: {
        getSession: supabase.getSession,
        signInAnonymously: supabase.signInAnonymously,
        linkIdentity: supabase.linkIdentity,
      },
    });
  });

  it("signs in anonymously when no session exists", async () => {
    supabase.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.signInAnonymously.mockResolvedValue({
      data: { user: { id: "anon-1" } },
      error: null,
    });

    const result = await ensureGuestSession();
    expect(result).toEqual({ ok: true });
    expect(supabase.getSession).toHaveBeenCalled();
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("reuses an existing session and never calls signInAnonymously", async () => {
    supabase.getSession.mockResolvedValue({
      data: { session: { access_token: "existing-token" } },
      error: null,
    });

    const result = await ensureGuestSession();
    expect(result).toEqual({ ok: true });
    expect(supabase.getSession).toHaveBeenCalled();
    expect(supabase.signInAnonymously).not.toHaveBeenCalled();
  });

  it("two simultaneous ensureGuestSession calls share one sign-in", async () => {
    let resolveSignIn!: (val: unknown) => void;
    const signInPromise = new Promise((resolve) => {
      resolveSignIn = resolve;
    });
    supabase.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.signInAnonymously.mockImplementation(() => signInPromise);

    const call1 = ensureGuestSession();
    const call2 = ensureGuestSession();

    resolveSignIn({ data: { user: { id: "anon-shared" } }, error: null });

    const [res1, res2] = await Promise.all([call1, call2]);
    expect(res1).toEqual({ ok: true });
    expect(res2).toEqual({ ok: true });
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("returns { ok: false, message } when anonymous sign-in fails, and calls it once, never in a loop", async () => {
    supabase.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.signInAnonymously.mockResolvedValue({
      data: null,
      error: { message: "Anonymous sign-ins are disabled" },
    });

    const result = await ensureGuestSession();
    expect(result).toEqual({
      ok: false,
      message: "Anonymous sign-ins are disabled",
    });
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("retries after a synchronous failure when env vars are unset and then set", async () => {
    envMock.NEXT_PUBLIC_SUPABASE_URL = undefined;
    envMock.NEXT_PUBLIC_SUPABASE_ANON_KEY = undefined;
    vi.resetModules();

    const { ensureGuestSession: freshEnsureGuestSession } = await import("./client");
    const first = await freshEnsureGuestSession();
    expect(first).toEqual({
      ok: false,
      message: expect.any(String),
    });

    envMock.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    envMock.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    supabase.getSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabase.signInAnonymously.mockResolvedValue({
      data: { user: { id: "anon-after-env" } },
      error: null,
    });

    const second = await freshEnsureGuestSession();
    expect(second).toEqual({ ok: true });
    expect(supabase.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("linkProvider calls linkIdentity with the provider and a redirectTo", async () => {
    supabase.linkIdentity.mockResolvedValue({
      data: {},
      error: null,
    });

    vi.stubGlobal("window", { location: { href: "https://oddsketch.example/play" } });
    try {
      const result = await linkProvider("google");
      expect(result).toEqual({ ok: true });
      expect(supabase.linkIdentity).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo: "https://oddsketch.example/play",
        },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("linkProvider omits redirectTo when window is undefined and no option is passed", async () => {
    supabase.linkIdentity.mockResolvedValue({
      data: {},
      error: null,
    });

    const result = await linkProvider("google");
    expect(result).toEqual({ ok: true });
    expect(supabase.linkIdentity).toHaveBeenCalledWith({
      provider: "google",
    });
  });

  it("linkProvider returns { ok: false, message } on error", async () => {
    supabase.linkIdentity.mockResolvedValue({
      data: null,
      error: { message: "Identity link failed" },
    });

    const result = await linkProvider("discord");
    expect(result).toEqual({
      ok: false,
      message: "Identity link failed",
    });
  });

  it("getAccessToken returns the current session's token, and the new one after a refresh", async () => {
    supabase.getSession
      .mockResolvedValueOnce({
        data: { session: { access_token: "token-v1" } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { session: { access_token: "token-v2" } },
        error: null,
      });

    const token1 = await getAccessToken();
    const token2 = await getAccessToken();

    expect(token1).toBe("token-v1");
    expect(token2).toBe("token-v2");
    expect(supabase.getSession).toHaveBeenCalledTimes(2);
  });

  it("the module exports no React component", () => {
    for (const exportName of Object.keys(authModule)) {
      expect(exportName[0]).not.toMatch(/^[A-Z]/);
    }
    for (const exportName of Object.keys(barrelModule)) {
      expect(exportName[0]).not.toMatch(/^[A-Z]/);
    }
  });

  it("getSupabaseBrowserClient returns a client instance", () => {
    const client = getSupabaseBrowserClient();
    expect(client).toBeDefined();
  });
});

describe("safeReturnUrl", () => {
  const origin = "https://play.example.test";

  it("keeps a return URL on this origin", () => {
    expect(authModule.safeReturnUrl(`${origin}/shop?buy=x`, origin)).toBe(`${origin}/shop?buy=x`);
    expect(authModule.safeReturnUrl("/profile", origin)).toBe(`${origin}/profile`);
  });

  it("refuses a return URL on another origin and falls back to the current page", () => {
    expect(authModule.safeReturnUrl("https://evil.example.test/steal", origin)).toBeUndefined();
    expect(authModule.safeReturnUrl("//evil.example.test/x", origin)).toBeUndefined();
  });
});
