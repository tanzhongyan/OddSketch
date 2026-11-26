import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "~/shared/config/env";

export type LinkProvider = "google" | "discord";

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

let inFlightGuestSession: Promise<{ ok: true } | { ok: false; message: string }> | null = null;

/**
 * Ensure an anonymous guest session exists. Concurrent calls share one in-flight promise.
 */
export async function ensureGuestSession(): Promise<{ ok: true } | { ok: false; message: string }> {
  if (inFlightGuestSession) {
    return inFlightGuestSession;
  }

  const attempt = (async (): Promise<{ ok: true } | { ok: false; message: string }> => {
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
      return {
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      };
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
 * Link an OAuth provider to the current session.
 */
export async function linkProvider(
  provider: LinkProvider,
  options?: { redirectTo?: string },
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const client = getSupabaseBrowserClient();
    const redirectTo =
      options?.redirectTo ?? (typeof window !== "undefined" ? window.location.href : undefined);

    const { error } = await client.auth.linkIdentity({
      provider,
      ...(redirectTo ? { options: { redirectTo } } : {}),
    });
    if (error) {
      return { ok: false, message: error.message };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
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
