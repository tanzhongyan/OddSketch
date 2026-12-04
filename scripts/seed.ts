/**
 * Seed the database with deterministic demo data: a fixed PRNG seed, two
 * tenants, and rows for every empty state. Local development only.
 *
 * Usage: bun scripts/seed.ts
 */

import { seedCatalogue } from "../src/features/cosmetics/server";
import { seedPowerUps } from "../src/features/power-ups/server";
import { db } from "../src/server/db";
import { examples, feedback } from "../src/server/db/schema";
import { assertLocalDev } from "../src/shared/config/dev-guard";
import { env } from "../src/shared/config/env";
import { seedDevAccounts } from "./dev-accounts";
import { assertDevAccountTarget, assertSeedTarget } from "./seed-guard";
import { seedDemoRequests } from "./seed-requests";

assertLocalDev();
assertSeedTarget(process.env, process.argv.slice(2));

/** Mulberry32 with a fixed seed: the same rows on every run. */
const random = (() => {
  let state = 0x51e9;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();

const pick = <T>(items: T[]): T => {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("pick from an empty list");
  return item;
};

const tenants = ["acme-alice", "globex-bob"];
const titles = ["Launch checklist", "Onboarding flow", "Pricing tiers", "API tokens"];

for (const ownerId of tenants) {
  for (const title of titles.slice(0, 2)) {
    await db.insert(examples).values({
      ownerId,
      title: `${title} (${ownerId})`,
      body: "Seeded example slice row.",
    });
  }
  await db.insert(feedback).values({
    ownerId,
    kind: pick(["idea", "praise", "bug"]),
    score: 8,
    body: "Seeded feedback from the demo tenant.",
    page: "/examples",
  });
}

async function supabaseAuthUp(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

const catalogue = await seedCatalogue(db);
const powerUpRows = await seedPowerUps(db);

const remote = process.argv.slice(2).includes("--allow-remote");
let devAccounts = "dev accounts skipped for a remote target";
let requests = "demo Requests skipped for a remote target";
if (!remote) {
  const seeded = await seedDemoRequests(db, new Date());
  requests = `${seeded.created} of ${seeded.campaignIds.length} demo Requests added`;
  assertDevAccountTarget(process.env);
  devAccounts = (await supabaseAuthUp(env.NEXT_PUBLIC_SUPABASE_URL))
    ? await seedDevAccounts(db, env)
    : "dev accounts skipped: local Supabase Auth is not running (supabase start)";
}

console.log(
  `seed: 2 tenants, sample examples and feedback seeded; ${catalogue.inserted} catalogue items and ${powerUpRows.inserted} power-ups added; ${requests}; ${devAccounts}`,
);
process.exit(0);
