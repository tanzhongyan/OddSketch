/**
 * Seeds demo Doodle Requests through the ad-bounties domain functions: two live Requests, one in
 * voting with sample drawings, and one pinned Request whose winners came from real counted votes.
 * Local development only; `bun scripts/unseed.ts` removes them.
 *
 * Idempotent: each run finds the Requests it made before and only moves them on toward their
 * target status, so a second run adds no rows.
 */

import { readFileSync } from "node:fs";
import {
  type Drawing,
  type SeedCampaignInput,
  seedCampaignInputSchema,
} from "@repo/shared/contract";
import { and, count, eq } from "drizzle-orm";
import {
  advanceCampaign,
  approveAd,
  castVote,
  getDuel,
  seedCampaign,
  submitAd,
} from "~/features/ad-bounties/server";
import type { Db } from "~/server/db";
import { adEntries, campaigns, players, votes } from "~/server/db/schema";
import { bubbleMonsterDrawing, hauntedLoafDrawing } from "./seed-request-drawings";

type Target = "live" | "voting" | "pinned";

type RequestSpec = {
  target: Target;
  description: string;
  requesterName: string;
  link: string | null;
  picture: { file: string; alt: string } | null;
  cosmeticId: string;
  placePoints: readonly [number | null, number | null, number | null];
  slots: number;
  /** Offsets from `now` in hours. */
  hours: { starts: number; ends: number; votingEnds: number };
  drawing?: (index: number) => Drawing;
  /** Votes each seed voter casts while the Request is in voting. */
  votesPerVoter?: number;
};

const HOUR_MS = 3_600_000;

const ARTISTS = [
  { id: "00000000-0000-4000-8000-000000000301", handle: "Mossy Ghost", character: "blobby" },
  { id: "00000000-0000-4000-8000-000000000302", handle: "Sleepy Pumpkin", character: "jack-o-lil" },
  { id: "00000000-0000-4000-8000-000000000303", handle: "Tiny Bat", character: "mewsper" },
  { id: "00000000-0000-4000-8000-000000000304", handle: "Lantern Lou", character: "lantern-lou" },
  { id: "00000000-0000-4000-8000-000000000305", handle: "Toast Boo", character: "toast-ghost" },
  { id: "00000000-0000-4000-8000-000000000306", handle: "Cloud Nine", character: "lil-cloud" },
] as const;

/** Voters stay under ONE_SIDED_MIN_VOTES each, so the side-bias filter never drops them. */
const VOTERS = Array.from({ length: 8 }, (_, i) => ({
  id: `00000000-0000-4000-8000-0000000004${String(i + 1).padStart(2, "0")}`,
  handle: `Seed Voter ${i + 1}`,
  character: "blobby",
}));

export const SEED_REQUESTS: readonly RequestSpec[] = [
  {
    target: "live",
    description: "Draw a ghost enjoying a very large cup of cocoa.",
    requesterName: "Grave Grounds Coffee",
    link: "https://grave-grounds.example.com",
    picture: {
      file: "cocoa-ghost.webp",
      alt: "A smiling crayon ghost peeking out of a giant steaming cup of cocoa.",
    },
    cosmeticId: "espresso-auger",
    placePoints: [300, 150, null],
    slots: 5,
    hours: { starts: -6, ends: 18, votingEnds: 72 },
  },
  {
    target: "live",
    description: "A sneaky sock escaping from a bubbling washing machine.",
    requesterName: "Mothball Laundromat",
    link: null,
    picture: null,
    cosmeticId: "suds-scoop",
    placePoints: [200, null, null],
    slots: 4,
    hours: { starts: -2, ends: 54, votingEnds: 102 },
  },
  {
    target: "voting",
    description: "A haunted loaf of bread, mid-escape.",
    requesterName: "Bonebreak Bikes",
    link: "https://bonebreak-bikes.example.com",
    picture: {
      file: "haunted-loaf.webp",
      alt: "A wide-eyed loaf of bread running away on tiny legs with ghostly wisps.",
    },
    cosmeticId: "spoke-pick",
    placePoints: [250, 100, null],
    slots: 4,
    hours: { starts: -72, ends: -24, votingEnds: 27 },
    drawing: hauntedLoafDrawing,
    votesPerVoter: 3,
  },
  {
    target: "pinned",
    description: "A grumpy bubble-gum monster blowing a giant pink bubble.",
    requesterName: "Bubble Crypt Candy",
    link: "https://bubble-crypt.example.com",
    picture: {
      file: "gloomy-gum.webp",
      alt: "A grumpy purple monster blowing a huge shiny pink bubble-gum bubble.",
    },
    cosmeticId: "suds-scoop",
    placePoints: [300, 150, null],
    slots: 4,
    hours: { starts: -168, ends: -96, votingEnds: -48 },
    drawing: bubbleMonsterDrawing,
    votesPerVoter: 9,
  },
];

function pictureBase64(file: string): string {
  return readFileSync(new URL(`../public/requests/${file}`, import.meta.url)).toString("base64");
}

function seedInput(spec: RequestSpec, now: Date): SeedCampaignInput {
  const at = (hours: number) => new Date(now.getTime() + hours * HOUR_MS).toISOString();
  return seedCampaignInputSchema.parse({
    description: spec.description,
    requesterName: spec.requesterName,
    link: spec.link,
    prizes: {
      entryPoints: 50,
      places: spec.placePoints.map((points, i) => ({
        place: i + 1,
        cosmeticId: spec.cosmeticId,
        points,
      })),
    },
    referenceImage: spec.picture
      ? { base64: pictureBase64(spec.picture.file), alt: spec.picture.alt }
      : null,
    startsAt: at(spec.hours.starts),
    endsAt: at(spec.hours.ends),
    votingEndsAt: at(spec.hours.votingEnds),
    slots: spec.slots,
  });
}

/** Mulberry32 with a fixed seed, so duel picks repeat run to run. */
function prng(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function findOrCreate(
  db: Db,
  spec: RequestSpec,
  now: Date,
): Promise<{ id: string; created: boolean }> {
  const [existing] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(
      and(
        eq(campaigns.requesterName, spec.requesterName),
        eq(campaigns.description, spec.description),
      ),
    );
  const id = existing?.id ?? (await seedCampaign(db, seedInput(spec, now))).campaignId;
  // The seed marker lets unseed remove the Request; no product query reads it.
  await db.update(campaigns).set({ isSeed: true }).where(eq(campaigns.id, id));
  return { id, created: !existing };
}

async function statusOf(db: Db, id: string) {
  const [row] = await db
    .select({ status: campaigns.status, startsAt: campaigns.startsAt })
    .from(campaigns)
    .where(eq(campaigns.id, id));
  if (!row) throw new Error(`Seed Request ${id} vanished`);
  return row;
}

async function sendDrawings(db: Db, id: string, spec: RequestSpec, startsAt: Date): Promise<void> {
  const draw = spec.drawing;
  if (!draw) return;
  const drawnAt = new Date(startsAt.getTime() + HOUR_MS);
  const entries = await db
    .select({ id: adEntries.id, playerId: adEntries.playerId, state: adEntries.moderationState })
    .from(adEntries)
    .where(eq(adEntries.campaignId, id));
  const sent = new Set(entries.map((entry) => entry.playerId));
  for (const [index, artist] of ARTISTS.entries()) {
    if (sent.has(artist.id)) continue;
    const { adId, moderationState } = await submitAd(
      db,
      artist.id,
      { campaignId: id, strokes: draw(index) },
      drawnAt,
    );
    entries.push({ id: adId, playerId: artist.id, state: moderationState });
  }
  for (const entry of entries) {
    if (entry.state === "pending") await approveAd(db, entry.id);
  }
}

/**
 * Tops each voter up to `votesPerVoter` votes. A voter picks the drawing by the earlier artist,
 * so the ranking follows artist order.
 */
async function castSeedVotes(db: Db, id: string, votesPerVoter: number): Promise<void> {
  const entries = await db
    .select({ id: adEntries.id, playerId: adEntries.playerId })
    .from(adEntries)
    .where(eq(adEntries.campaignId, id));
  const order = new Map<string, number>(ARTISTS.map((artist, i) => [artist.id, i]));
  const rankOf = new Map(entries.map((entry) => [entry.id, order.get(entry.playerId) ?? 99]));
  const random = prng(0x5eed);
  for (const voter of VOTERS) {
    const [already] = await db
      .select({ total: count() })
      .from(votes)
      .where(and(eq(votes.campaignId, id), eq(votes.voterId, voter.id)));
    for (let cast = already?.total ?? 0; cast < votesPerVoter; cast += 1) {
      const duel = await getDuel(db, voter.id, { campaignId: id }, random);
      if (duel.done) break;
      const left = duel.left.adId;
      const right = duel.right.adId;
      const leftWins = (rankOf.get(left) ?? 99) <= (rankOf.get(right) ?? 99);
      await castVote(db, voter.id, {
        campaignId: id,
        winnerId: leftWins ? left : right,
        loserId: leftWins ? right : left,
      });
    }
  }
}

/** Moves one seed Request forward until it reaches its target status. */
async function converge(db: Db, id: string, spec: RequestSpec): Promise<void> {
  let current = await statusOf(db, id);
  if (current.status === "draft") {
    await advanceCampaign(db, id, "draft");
    current = await statusOf(db, id);
  }
  if (spec.target === "live") return;
  if (current.status === "live") {
    await sendDrawings(db, id, spec, current.startsAt);
    await advanceCampaign(db, id, "live");
    current = await statusOf(db, id);
  }
  if (current.status === "voting") {
    await castSeedVotes(db, id, spec.votesPerVoter ?? 0);
    if (spec.target === "pinned") await advanceCampaign(db, id, "voting");
  }
}

/** Seeds the demo Requests and their fictional players. Returns how many Requests were new. */
export async function seedDemoRequests(
  db: Db,
  now: Date,
): Promise<{ created: number; campaignIds: string[] }> {
  await db
    .insert(players)
    .values(
      [...ARTISTS, ...VOTERS].map((player) => ({
        id: player.id,
        handle: player.handle,
        character: player.character,
        linkedProvider: "seed",
        isSeed: true,
      })),
    )
    .onConflictDoNothing();

  let created = 0;
  const campaignIds: string[] = [];
  for (const spec of SEED_REQUESTS) {
    const request = await findOrCreate(db, spec, now);
    if (request.created) created += 1;
    await converge(db, request.id, spec);
    campaignIds.push(request.id);
  }
  return { created, campaignIds };
}
