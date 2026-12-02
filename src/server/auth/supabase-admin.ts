import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "~/shared/config/env";

let client: SupabaseClient | null = null;

function adminClient(): SupabaseClient {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase admin calls need SUPABASE_SERVICE_ROLE_KEY");
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export interface AuthUserFacts {
  id: string;
  anonymous: boolean;
  /** The account email, or null when the account has none (a guest, or a phone-only account). */
  email: string | null;
}

/** The Supabase user with that id, or null when there is none. Needs the service role key. */
export async function getAuthUser(userId: string): Promise<AuthUserFacts | null> {
  const { data, error } = await adminClient().auth.admin.getUserById(userId);
  if (error?.status === 404 || (!error && !data.user)) return null;
  if (error) throw new Error(`Supabase getUserById failed: ${error.message}`);
  return {
    id: data.user.id,
    anonymous: data.user.is_anonymous === true,
    email: data.user.email ?? null,
  };
}

/** Deletes every TOTP factor of the user and returns how many went. */
export async function deleteTotpFactors(userId: string): Promise<number> {
  const mfa = adminClient().auth.admin.mfa;
  const { data, error } = await mfa.listFactors({ userId });
  if (error) throw new Error(`Supabase listFactors failed: ${error.message}`);
  const totp = data.factors.filter((factor) => factor.factor_type === "totp");
  for (const factor of totp) {
    const result = await mfa.deleteFactor({ id: factor.id, userId });
    if (result.error) throw new Error(`Supabase deleteFactor failed: ${result.error.message}`);
  }
  return totp.length;
}

/** Deletes a Supabase user; a user already gone counts as deleted. Removes a guest after a merge. */
export async function deleteAuthUser(userId: string): Promise<void> {
  const { error } = await adminClient().auth.admin.deleteUser(userId);
  if (error && error.status !== 404)
    throw new Error(`Supabase deleteUser failed: ${error.message}`);
}

/** Bans or unbans a Supabase user so sign-in and token refresh are blocked or restored. */
export async function setUserBan(userId: string, banned: boolean): Promise<void> {
  const banDuration = banned ? "876000h" : "none";
  const { error } = await adminClient().auth.admin.updateUserById(userId, {
    ban_duration: banDuration,
  });
  if (error) {
    throw new Error(`Supabase updateUserById ban failed: ${error.message}`);
  }
}
