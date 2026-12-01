import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "~/shared/config/env";

export type LinkProvider = "google" | "discord";
export type LinkResult = { ok: true } | { ok: false; message: string };

const LINK_ATTEMPT_KEY = "oddsketch-link-attempt";
const GUEST_MERGE_KEY = "oddsketch-guest-merge";
const RETURN_PARAMS = ["error", "error_code", "error_description"] as const;

function sessionStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function currentHref(): string | undefined {
  return typeof window !== "undefined" ? window.location.href : undefined;
}

/** The return URL for a sign-in: `wanted` only when it is on this origin, else the current page. */
export function safeReturnUrl(wanted: string | undefined, origin?: string): string | undefined {
  const here = origin ?? (typeof window !== "undefined" ? window.location.origin : undefined);
  if (!wanted || !here) return currentHref();
  try {
    return new URL(wanted, here).origin === here ? new URL(wanted, here).href : currentHref();
  } catch {
    return currentHref();
  }
}

let browserClient: SupabaseClient | undefined;

/**
 * Return the browser Supabase client singleton, creating it lazily with default storage.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (!browserClient) {
    const url = env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
    }
    browserClient = createClient(url, anonKey);
  }
  return browserClient;
}

let inFlightGuestSession: Promise<LinkResult> | null = null;

/**
 * Ensure an anonymous guest session exists. Concurrent calls share one in-flight promise.
 */
export async function ensureGuestSession(): Promise<LinkResult> {
  if (inFlightGuestSession) {
    return inFlightGuestSession;
  }

  const attempt = (async (): Promise<LinkResult> => {
    try {
      const client = getSupabaseBrowserClient();
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) {
        return { ok: false, message: sessionError.message };
      }
      if (sessionData.session) {
        return { ok: true };
      }

      const { error: signInError } = await client.auth.signInAnonymously();
      if (signInError) {
        return { ok: false, message: signInError.message };
      }

      return { ok: true };
    } catch (err) {
      return { ok: false, message: errorMessage(err) };
    }
  })();

  inFlightGuestSession = attempt;
  void attempt.finally(() => {
    if (inFlightGuestSession === attempt) {
      inFlightGuestSession = null;
    }
  });

  return attempt;
}

/**
 * Link an OAuth provider to the current session. Remembers the attempt so the return can be read.
 */
export async function linkProvider(
  provider: LinkProvider,
  options?: { redirectTo?: string },
): Promise<LinkResult> {
  const store = sessionStore();
  try {
    const client = getSupabaseBrowserClient();
    const redirectTo = safeReturnUrl(options?.redirectTo);
    store?.setItem(LINK_ATTEMPT_KEY, provider);
    const { error } = await client.auth.linkIdentity({
      provider,
      ...(redirectTo ? { options: { redirectTo } } : {}),
    });
    if (error) {
      store?.removeItem(LINK_ATTEMPT_KEY);
      return { ok: false, message: error.message };
    }
    return { ok: true };
  } catch (err) {
    store?.removeItem(LINK_ATTEMPT_KEY);
    return { ok: false, message: errorMessage(err) };
  }
}

/**
 * Sign in to the player that already owns this identity, after an identity conflict.
 * Keeps the guest's access token first, so the guest's points can move after the return.
 */
export async function signInWithProvider(
  provider: LinkProvider,
  options?: { redirectTo?: string },
): Promise<LinkResult> {
  const store = sessionStore();
  const forget = () => {
    store?.removeItem(GUEST_MERGE_KEY);
    store?.removeItem(LINK_ATTEMPT_KEY);
  };
  try {
    const client = getSupabaseBrowserClient();
    const token = await getAccessToken();
    if (token) store?.setItem(GUEST_MERGE_KEY, token);
    store?.setItem(LINK_ATTEMPT_KEY, provider);
    const redirectTo = safeReturnUrl(options?.redirectTo);
    const { error } = await client.auth.signInWithOAuth({
      provider,
      ...(redirectTo ? { options: { redirectTo } } : {}),
    });
    if (error) {
      forget();
      return { ok: false, message: error.message };
    }
    return { ok: true };
  } catch (err) {
    forget();
    return { ok: false, message: errorMessage(err) };
  }
}

/** Returns the kept guest token and removes it, or null when none is kept. */
export function takeGuestMergeToken(): string | null {
  const store = sessionStore();
  const token = store?.getItem(GUEST_MERGE_KEY) ?? null;
  store?.removeItem(GUEST_MERGE_KEY);
  return token;
}

/** The provider of the sign-in attempt in flight, or null. */
export function readLinkAttempt(): LinkProvider | null {
  const value = sessionStore()?.getItem(LINK_ATTEMPT_KEY);
  return value === "google" || value === "discord" ? value : null;
}

/** Forgets the sign-in attempt in flight. */
export function clearLinkAttempt(): void {
  sessionStore()?.removeItem(LINK_ATTEMPT_KEY);
}

/** Signs out on this device, then starts a new guest session. */
export async function signOut(): Promise<LinkResult> {
  try {
    const client = getSupabaseBrowserClient();
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) return { ok: false, message: error.message };
    return await ensureGuestSession();
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

export type AuthReturn =
  | { kind: "linked"; provider: LinkProvider }
  | { kind: "conflict"; provider: LinkProvider }
  | { kind: "failed" }
  | null;

function returnParams(url: URL): URLSearchParams[] {
  return [url.searchParams, new URLSearchParams(url.hash.replace(/^#/, ""))];
}

/** Reads the outcome of a sign-in redirect from the query and the hash of the return URL. */
export function readAuthReturn(url: URL, attempted: LinkProvider | null): AuthReturn {
  if (!attempted) return null;
  const params = returnParams(url);
  const code = params.map((p) => p.get("error_code")).find(Boolean);
  if (code === "identity_already_exists") return { kind: "conflict", provider: attempted };
  if (code || params.some((p) => p.get("error"))) return { kind: "failed" };
  return { kind: "linked", provider: attempted };
}

/** Removes the sign-in error parameters from the address bar. */
export function clearAuthReturn(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  let changed = false;
  for (const key of RETURN_PARAMS) {
    if (url.searchParams.has(key) || hash.has(key)) changed = true;
    url.searchParams.delete(key);
    hash.delete(key);
  }
  if (!changed) return;
  const rest = hash.toString();
  url.hash = rest ? `#${rest}` : "";
  window.history.replaceState(window.history.state, "", url.toString());
}

export interface MergeResult {
  merged: boolean;
  points: number;
  items: number;
}

export type MergeGuest = (guestToken: string) => Promise<MergeResult>;

export type SignInOutcome =
  | { kind: "linked"; provider: LinkProvider }
  | { kind: "merged"; provider: LinkProvider; result: MergeResult }
  | { kind: "merge_failed"; provider: LinkProvider }
  | { kind: "conflict"; provider: LinkProvider }
  | { kind: "failed" }
  | null;

/**
 * Settles one sign-in return: forgets the attempt, takes the kept guest token whatever the
 * outcome, and on a linked return with a kept token calls `mergeGuest` once.
 */
export async function settleAuthReturn(url: URL, mergeGuest: MergeGuest): Promise<SignInOutcome> {
  const result = readAuthReturn(url, readLinkAttempt());
  clearLinkAttempt();
  const token = takeGuestMergeToken();
  if (result?.kind !== "linked" || !token) return result;
  try {
    const merge = await mergeGuest(token);
    return merge.merged
      ? { kind: "merged", provider: result.provider, result: merge }
      : { kind: "merge_failed", provider: result.provider };
  } catch {
    return { kind: "merge_failed", provider: result.provider };
  }
}

/**
 * Get the current session's access token, or null if no active session.
 */
export async function getAccessToken(): Promise<string | null> {
  try {
    const client = getSupabaseBrowserClient();
    const { data, error } = await client.auth.getSession();
    if (error || !data.session?.access_token) {
      return null;
    }
    return data.session.access_token;
  } catch {
    return null;
  }
}
