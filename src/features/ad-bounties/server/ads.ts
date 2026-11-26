import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, ne, type SQL, sql } from "drizzle-orm";
import type { Drawing } from "~/features/canvas-engine";
import { earnPoints, type Tx } from "~/features/points";
import type { db as database } from "~/server/db";
import { adEntries, adReports, campaigns, players } from "~/server/db/schema";
import type { SubmitAdInput } from "../schemas/ad-bounties";
import type { BillboardAd, BillboardCampaign, BillboardResult, SubmitAdResult } from "../types";
import { moderateAd, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

export type Db = typeof database;

function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const cause = (err as { cause?: { code?: string } }).cause;
  if (cause?.code === "23505") return true;
  const code = (err as { code?: string }).code;
  if (code === "23505") return true;
  return false;
}

async function withTx<T>(dbOrTx: Db | Tx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if ("transaction" in dbOrTx && typeof dbOrTx.transaction === "function") {
    return await dbOrTx.transaction(fn);
  }
  return await fn(dbOrTx as unknown as Tx);
}

export async function submitAd(
  db: Db | Tx,
  playerId: string,
  input: SubmitAdInput,
  now: Date,
): Promise<SubmitAdResult> {
  const [campaign] = await db
    .select({
      id: campaigns.id,
      status: campaigns.status,
      startsAt: campaigns.startsAt,
      endsAt: campaigns.endsAt,
    })
    .from(campaigns)
    .where(eq(campaigns.id, input.campaignId));

  if (!campaign) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Campaign not found",
    });
  }

  if (
    campaign.status !== "live" ||
    now.getTime() < campaign.startsAt.getTime() ||
    now.getTime() >= campaign.endsAt.getTime()
  ) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This campaign is not accepting drawings",
    });
  }

  const verdict = await moderateAd({
    strokes: input.strokes,
    playerId,
    campaignId: input.campaignId,
  });

  return await withTx(db, async (tx) => {
    try {
      const [row] = await tx
        .insert(adEntries)
        .values({
          campaignId: input.campaignId,
          playerId,
          strokes: input.strokes,
          moderationState: verdict,
          elo: 1000,
          pinned: false,
        })
        .returning({ id: adEntries.id });

      if (!row) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create ad entry",
        });
      }

      if (verdict === "approved") {
        await earnPoints(tx, {
          playerId,
          amount: 50,
          reason: "ad_approved",
          refKey: row.id,
        });
      }

      return {
        adId: row.id,
        moderationState: verdict,
      };
    } catch (err: unknown) {
      if (isUniqueViolation(err)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "You already entered this campaign",
        });
      }
      throw err;
    }
  });
}

const billboardCampaignColumns = {
  id: campaigns.id,
  brand: campaigns.brand,
  brief: campaigns.brief,
  link: campaigns.link,
  prize: campaigns.prize,
  status: campaigns.status,
  endsAt: campaigns.endsAt,
  votingEndsAt: campaigns.votingEndsAt,
  slots: campaigns.slots,
};

type BillboardCampaignRow = {
  id: string;
  brand: string;
  brief: string;
  link: string;
  prize: string;
  status: "live" | "voting" | "pinned";
  endsAt: Date;
  votingEndsAt: Date;
  slots: number;
};

function toBillboardCampaign(row: BillboardCampaignRow): BillboardCampaign {
  return {
    id: row.id,
    brand: row.brand,
    brief: row.brief,
    link: row.link,
    prize: row.prize,
    status: row.status,
    endsAt: row.endsAt,
    votingEndsAt: row.votingEndsAt,
    slots: row.slots,
  };
}

type PinnedAdRow = {
  id: string;
  campaignId: string;
  rank: number | null;
  strokes: unknown;
  brand: string;
  link: string;
  prize: string;
  artistHandle: string | null;
  artistCharacter: string | null;
};

function toBillboardAd(row: PinnedAdRow): BillboardAd {
  return {
    id: row.id,
    campaignId: row.campaignId,
    rank: row.rank ?? 0,
    strokes: row.strokes as Drawing,
    brand: row.brand,
    link: row.link,
    prize: row.prize,
    artistHandle: row.artistHandle ?? "Unknown ghost",
    artistCharacter: row.artistCharacter ?? "ghost",
  };
}

async function fetchPinnedAds(db: Db | Tx, where: SQL, orderBy: SQL[]): Promise<BillboardAd[]> {
  const rows = await db
    .select({
      id: adEntries.id,
      campaignId: adEntries.campaignId,
      rank: adEntries.pinRank,
      strokes: adEntries.strokes,
      brand: campaigns.brand,
      link: campaigns.link,
      prize: campaigns.prize,
      artistHandle: players.handle,
      artistCharacter: players.character,
    })
    .from(adEntries)
    .innerJoin(campaigns, eq(adEntries.campaignId, campaigns.id))
    .leftJoin(players, eq(adEntries.playerId, players.id))
    .where(and(eq(adEntries.pinned, true), ne(adEntries.moderationState, "hidden"), where))
    .orderBy(...orderBy);

  return rows.map(toBillboardAd);
}

export async function listBillboard(db: Db | Tx, campaignId?: string): Promise<BillboardResult> {
  if (campaignId !== undefined) {
    const [campaignRow] = await db
      .select(billboardCampaignColumns)
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));

    if (
      !campaignRow ||
      (campaignRow.status !== "live" &&
        campaignRow.status !== "voting" &&
        campaignRow.status !== "pinned")
    ) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Campaign not found",
      });
    }

    const campaign = toBillboardCampaign({ ...campaignRow, status: campaignRow.status });

    if (campaign.status !== "pinned") {
      return {
        campaigns: [campaign],
        ads: [],
      };
    }

    const ads = await fetchPinnedAds(db, eq(adEntries.campaignId, campaignId), [
      asc(adEntries.pinRank),
      asc(adEntries.id),
    ]);

    return {
      campaigns: [campaign],
      ads,
    };
  }

  const campaignRows = await db
    .select(billboardCampaignColumns)
    .from(campaigns)
    .where(inArray(campaigns.status, ["live", "voting"]))
    .orderBy(desc(campaigns.startsAt), desc(campaigns.id));

  const billboardCampaigns: BillboardCampaign[] = [];
  for (const row of campaignRows) {
    if (row.status === "live" || row.status === "voting") {
      billboardCampaigns.push(toBillboardCampaign({ ...row, status: row.status }));
    }
  }

  const billboardAds = await fetchPinnedAds(db, eq(campaigns.status, "pinned"), [
    desc(campaigns.startsAt),
    asc(adEntries.pinRank),
    asc(adEntries.id),
  ]);

  return {
    campaigns: billboardCampaigns,
    ads: billboardAds,
  };
}

export async function reportAd(db: Db | Tx, reporterId: string, adId: string): Promise<void> {
  await withTx(db, async (tx) => {
    const [ad] = await tx
      .select({
        id: adEntries.id,
        moderationState: adEntries.moderationState,
        campaignStatus: campaigns.status,
      })
      .from(adEntries)
      .innerJoin(campaigns, eq(adEntries.campaignId, campaigns.id))
      .where(eq(adEntries.id, adId))
      .for("update", { of: adEntries });

    if (
      ad?.moderationState !== "approved" ||
      (ad.campaignStatus !== "voting" && ad.campaignStatus !== "pinned")
    ) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Ad not found",
      });
    }

    await tx
      .insert(adReports)
      .values({
        adId,
        reporterId,
      })
      .onConflictDoNothing();

    const [countRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(adReports)
      .where(eq(adReports.adId, adId));

    const count = countRow?.count ?? 0;
    if (count >= REPORT_AUTO_HIDE_THRESHOLD) {
      await tx.update(adEntries).set({ moderationState: "hidden" }).where(eq(adEntries.id, adId));
    }
  });
}
