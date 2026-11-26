import { createClient } from "@supabase/supabase-js";
import { env } from "~/shared/config/env";
import type { Claims } from "./index";

/**
 * Verify a Supabase access token and return its claims, or null when the token is not valid.
 * This is the only module that talks to Supabase for identity.
 */
export async function verifyAccessToken(token: string): Promise<Claims | null> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data) return null;
  return data.claims as Claims;
}
