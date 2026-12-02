import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "~/shared/config/env";
import type { Claims } from "./index";

let cached: { key: string; client: SupabaseClient } | undefined;

/** One client per url and key; auth-js caches the JWKS inside it. */
function clientFor(url: string, anonKey: string): SupabaseClient {
  const key = `${url}|${anonKey}`;
  if (cached?.key !== key) {
    cached = {
      key,
      client: createClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    };
  }
  return cached.client;
}

/**
 * Verify a Supabase access token and return its claims, or null when the token is not valid.
 * This is the only module that talks to Supabase for identity.
 */
export async function verifyAccessToken(token: string): Promise<Claims | null> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const { data, error } = await clientFor(url, anonKey).auth.getClaims(token);
  if (error || !data) return null;
  return data.claims as Claims;
}
