/**
 * Local dev accounts for `make seed`: a player who owns cosmetics and an admin who opens /admin.
 * They live in LOCAL Supabase Auth; the caller must have passed the local-only guards.
 */

import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { CATALOGUE_SEED, equipCosmetic } from "../src/features/cosmetics/server";
import { earnPoints } from "../src/features/points";
import { ensurePlayer } from "../src/server/auth/players";
import type { Db } from "../src/server/db";
import { adminAllowlist, inventory } from "../src/server/db/schema";

export const DEV_PLAYER_EMAIL = "player@oddsketch.test";
export const DEV_ADMIN_EMAIL = "admin@oddsketch.test";
export const DEV_PASSWORD = "oddsketch-dev";
export const DEV_TOTP_SECRET = "KRSXG5DSNFXGOIDPOJSGC5DFEBRGKYTM";

const DEV_FACTOR_ID = "5e1d0000-0000-4000-8000-0000000000a1";
const DEV_POINTS = 100_000;
const DEV_POINTS_REF = "dev-seed";

interface DevAccountEnv {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

async function ensureAuthUser(
  auth: ReturnType<typeof createClient>["auth"],
  email: string,
): Promise<string> {
  const { data, error } = await auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`Supabase listUsers failed: ${error.message}`);
  const existing = data.users.find((user) => user.email === email);
  if (existing) return existing.id;
  const created = await auth.admin.createUser({
    email,
    password: DEV_PASSWORD,
    email_confirm: true,
  });
  if (created.error) throw new Error(`Supabase createUser failed: ${created.error.message}`);
  return created.data.user.id;
}

/** Owns one item per kind and rarity, and wears the rarest item of every other kind. */
async function grantSpread(db: Db, playerId: string): Promise<number> {
  const spread = new Map<string, (typeof CATALOGUE_SEED)[number]>();
  for (const item of CATALOGUE_SEED) {
    const key = `${item.kind}:${item.rarity}`;
    if (!spread.has(key)) spread.set(key, item);
  }
  const items = [...spread.values()];
  await db
    .insert(inventory)
    .values(items.map((item) => ({ playerId, cosmeticId: item.id, source: "event" })))
    .onConflictDoNothing();
  const kinds = [...new Set(items.map((item) => item.kind))];
  for (const [index, kind] of kinds.entries()) {
    if (index % 2 === 1) continue;
    const owned = items.filter((item) => item.kind === kind);
    const pick = owned.at(-1);
    if (pick) await equipCosmetic(db, playerId, pick.id);
  }
  return items.length;
}

/** Idempotent: a second run finds every row in place and changes nothing. */
export async function seedDevAccounts(db: Db, env: DevAccountEnv): Promise<string> {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env;
  if (!url || !key) {
    throw new Error("Dev accounts need NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  }
  const { auth } = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const playerId = await ensureAuthUser(auth, DEV_PLAYER_EMAIL);
  const adminId = await ensureAuthUser(auth, DEV_ADMIN_EMAIL);

  for (const id of [playerId, adminId]) {
    await ensurePlayer(db, { id, linked: true, provider: "email", aal: "aal1", totpAt: null });
    await db.transaction((tx) =>
      earnPoints(tx, {
        playerId: id,
        amount: DEV_POINTS,
        reason: "admin_adjust",
        refKey: DEV_POINTS_REF,
      }),
    );
  }
  const owned = await grantSpread(db, playerId);

  await db
    .insert(adminAllowlist)
    .values({ userId: adminId, role: "staff", grantedBy: adminId })
    .onConflictDoNothing();
  // Supabase Auth has no admin call to enrol a verified factor with a chosen secret.
  await db.execute(sql`
    delete from auth.mfa_factors
    where user_id = ${adminId}::uuid and factor_type = 'totp' and id <> ${DEV_FACTOR_ID}::uuid`);
  await db.execute(sql`
    insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
    values (${DEV_FACTOR_ID}::uuid, ${adminId}::uuid, 'dev-totp', 'totp', 'verified', now(), now(), ${DEV_TOTP_SECRET})
    on conflict (id) do update set status = 'verified', secret = excluded.secret`);

  return `dev accounts ${DEV_PLAYER_EMAIL} (${owned} cosmetics) and ${DEV_ADMIN_EMAIL} (staff, TOTP) ready`;
}
