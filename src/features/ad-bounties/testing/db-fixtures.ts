import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { db } from "~/server/db";
import {
  adEntries,
  adReports,
  campaignImages,
  campaignPlaces,
  campaigns,
  players,
  voteIssuances,
  votes,
} from "~/server/db/schema";
import { canonicalPair, duelSides } from "../lib/pairing";

const DAY_MS = 86_400_000;

/**
 * Rows for ad-bounties db tests. Each test file makes one set and calls `cleanup` after each
 * test; ledger rows stay because the ledger is append-only and players are random ids.
 */
export function requestRows() {
  const made = { players: [] as string[], campaigns: [] as string[] };

  const player = async (extra: Partial<typeof players.$inferInsert> = {}) => {
    const id = randomUUID();
    made.players.push(id);
    await db
      .insert(players)
      .values({ id, handle: `req-${id.slice(0, 8)}`, linkedProvider: "google", ...extra });
    return id;
  };

  const campaign = async (
    extra: Partial<typeof campaigns.$inferInsert> = {},
    options: {
      places?: { cosmeticId?: string; points?: number | null }[];
      image?: { contentType: string; bytes: Uint8Array; altText: string };
    } = {},
  ) => {
    const now = Date.now();
    const [row] = await db
      .insert(campaigns)
      .values({
        description: "Draw a cup of coffee for a skeleton",
        requesterName: "Grave Grounds Coffee",
        link: "https://example.com/grave-grounds",
        startsAt: new Date(now - DAY_MS),
        endsAt: new Date(now + DAY_MS),
        votingEndsAt: new Date(now + 2 * DAY_MS),
        status: "live",
        slots: 3,
        ...extra,
      })
      .returning();
    if (!row) throw new Error("campaign insert failed");
    made.campaigns.push(row.id);
    const places = options.places ?? [{ points: null }];
    if (places.length > 0) {
      await db.insert(campaignPlaces).values(
        places.map((place, index) => ({
          campaignId: row.id,
          place: index + 1,
          cosmeticId: place.cosmeticId ?? "espresso-auger",
          points: place.points ?? null,
        })),
      );
    }
    if (options.image)
      await db.insert(campaignImages).values({ campaignId: row.id, ...options.image });
    return row;
  };

  const ad = async (
    campaignId: string,
    playerId?: string,
    extra: Partial<typeof adEntries.$inferInsert> = {},
  ) => {
    const [row] = await db
      .insert(adEntries)
      .values({
        campaignId,
        playerId: playerId ?? (await player()),
        strokes: makeFakeDrawing(3),
        moderationState: "approved",
        ...extra,
      })
      .returning();
    if (!row) throw new Error("ad insert failed");
    return row;
  };

  /** A stored vote with the side `duelSides` gives, unless `winnerSide` is named. */
  const vote = async (
    campaignId: string,
    voterId: string,
    winnerId: string,
    loserId: string,
    winnerSide?: "left" | "right",
  ) => {
    const { low, high } = canonicalPair(winnerId, loserId);
    const side =
      winnerSide ?? (duelSides(voterId, winnerId, loserId).left === winnerId ? "left" : "right");
    const [row] = await db
      .insert(votes)
      .values({ campaignId, voterId, adLowId: low, adHighId: high, winnerId, winnerSide: side })
      .returning();
    if (!row) throw new Error("vote insert failed");
    return row;
  };

  /** A pair the server showed `voterId`, issued `ageMs` ago. */
  const issue = async (
    campaignId: string,
    voterId: string,
    leftAdId: string,
    rightAdId: string,
    ageMs = 0,
  ) => {
    await db.insert(voteIssuances).values({
      campaignId,
      voterId,
      leftAdId,
      rightAdId,
      issuedAt: new Date(Date.now() - ageMs),
    });
  };

  const track = (campaignId: string) => made.campaigns.push(campaignId);

  const cleanup = async () => {
    if (made.campaigns.length > 0) {
      await db.delete(votes).where(inArray(votes.campaignId, made.campaigns));
      await db.delete(adEntries).where(inArray(adEntries.campaignId, made.campaigns));
      await db.delete(campaigns).where(inArray(campaigns.id, made.campaigns));
    }
    if (made.players.length > 0) {
      await db.delete(adReports).where(inArray(adReports.reporterId, made.players));
      await db.delete(votes).where(inArray(votes.voterId, made.players));
      await db.delete(adEntries).where(inArray(adEntries.playerId, made.players));
      await db.delete(players).where(inArray(players.id, made.players));
    }
    made.players = [];
    made.campaigns = [];
  };

  return { player, campaign, ad, vote, issue, track, cleanup };
}
