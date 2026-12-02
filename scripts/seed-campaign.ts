import { and, eq } from "drizzle-orm";
import { makeFakeDrawing } from "~/features/canvas-engine";
import type { Db } from "~/server/db";
import { adEntries, campaignPlaces, campaigns, players } from "~/server/db/schema";
import { assertSeedTarget } from "./seed-guard";
import { assertNotProductionEnv } from "./unseed";

export const SEED_BRAND = "Gloomy Gum";

const SEED_PLAYERS = [
  { id: "00000000-0000-4000-8000-000000000101", handle: "ink-otter" },
  { id: "00000000-0000-4000-8000-000000000102", handle: "chalk-moth" },
  { id: "00000000-0000-4000-8000-000000000103", handle: "neon-frog" },
  { id: "00000000-0000-4000-8000-000000000104", handle: "pixel-crow" },
  { id: "00000000-0000-4000-8000-000000000105", handle: "doodle-lynx" },
  { id: "00000000-0000-4000-8000-000000000106", handle: "sketch-newt" },
] as const;

/**
 * Guard refusing execution in production or preview environments.
 * Throws when NODE_ENV is "production" or VERCEL_ENV is "production" or "preview".
 */
export function assertSeedAllowed(environment: {
  nodeEnv: string | undefined;
  vercelEnv: string | undefined;
}): void {
  assertNotProductionEnv(
    { NODE_ENV: environment.nodeEnv, VERCEL_ENV: environment.vercelEnv },
    "seed",
  );
}

/**
 * Seeds one demo voting Request for Gloomy Gum with 6 approved drawings by 6 seed players.
 * Idempotent: re-running converges to the same Request, players, and drawings without writing ledger rows.
 */
export async function seedDemoCampaign(
  db: Db,
  now: Date,
): Promise<{ campaignId: string; created: boolean }> {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(and(eq(campaigns.requesterName, SEED_BRAND), eq(campaigns.isSeed, true)));

    let campaignId: string;
    let created: boolean;

    if (existing) {
      campaignId = existing.id;
      created = false;
    } else {
      const startsAt = new Date(now.getTime() - 24 * 3600_000);
      const endsAt = new Date(now.getTime() - 3600_000);
      const votingEndsAt = new Date(now.getTime() + 48 * 3600_000);

      const [inserted] = await tx
        .insert(campaigns)
        .values({
          description: "Draw a gloomy raincloud blowing a giant bubble for Gloomy Gum.",
          requesterName: SEED_BRAND,
          link: "https://gloomy-gum.example.com",
          entryPoints: 50,
          startsAt,
          endsAt,
          votingEndsAt,
          status: "voting",
          slots: 3,
          isSeed: true,
        })
        .returning({ id: campaigns.id });

      if (!inserted) {
        throw new Error("Failed to insert demo campaign");
      }

      campaignId = inserted.id;
      created = true;
    }

    await tx
      .insert(campaignPlaces)
      .values([
        { campaignId, place: 1, cosmeticId: "espresso-auger", points: null },
        { campaignId, place: 2, cosmeticId: "espresso-auger", points: null },
        { campaignId, place: 3, cosmeticId: "espresso-auger", points: null },
      ])
      .onConflictDoNothing();

    await tx
      .insert(players)
      .values(
        SEED_PLAYERS.map((player) => ({
          id: player.id,
          handle: player.handle,
          character: "ghost",
          linkedProvider: "seed",
          isSeed: true,
        })),
      )
      .onConflictDoNothing();

    await tx
      .insert(adEntries)
      .values(
        SEED_PLAYERS.map((player, index) => ({
          campaignId,
          playerId: player.id,
          strokes: makeFakeDrawing(index + 1),
          moderationState: "approved",
          pinned: false,
        })),
      )
      .onConflictDoNothing({
        target: [adEntries.campaignId, adEntries.playerId],
      });

    return { campaignId, created };
  });
}

if ((import.meta as unknown as { main?: boolean }).main) {
  const { env } = await import("~/shared/config/env");
  try {
    assertSeedAllowed({ nodeEnv: env.NODE_ENV, vercelEnv: env.VERCEL_ENV });
    assertSeedTarget(process.env, process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const { db } = await import("~/server/db");
  const result = await seedDemoCampaign(db, new Date());
  console.log(
    `seed-campaign: ${result.created ? "created" : "existing"} campaign ${result.campaignId}`,
  );
  process.exit(0);
}
