import { randomUUID } from "node:crypto";
import type { SeedCampaignInput } from "@repo/shared/contract";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { aal2Session, callerAs, grantStaffForTest } from "~/server/api/test-session";
import { db } from "~/server/db";
import { adEntries, adminAudit, adReports, campaigns, players } from "~/server/db/schema";

const createdCampaigns: string[] = [];
const createdPlayers: string[] = [];

afterEach(async () => {
  for (const id of createdCampaigns.splice(0)) {
    await db.delete(adEntries).where(eq(adEntries.campaignId, id));
    await db.delete(campaigns).where(eq(campaigns.id, id));
  }
  for (const id of createdPlayers.splice(0)) {
    await db.delete(players).where(eq(players.id, id));
  }
});

const baseInput = (extra: Partial<SeedCampaignInput> = {}): SeedCampaignInput => ({
  description: "Draw a haunted kettle for Steep Ghost Tea",
  requesterName: "Steep Ghost Tea",
  link: "https://steepghost.example.test",
  prizes: {
    entryPoints: 50,
    places: [{ place: 1, cosmeticId: "espresso-auger", points: 200 }],
  },
  referenceImage: null,
  startsAt: "2027-01-10T00:00:00.000Z",
  endsAt: "2027-01-12T00:00:00.000Z",
  votingEndsAt: "2027-01-14T00:00:00.000Z",
  slots: 4,
  ...extra,
});

async function staffCaller() {
  const staffId = randomUUID();
  await grantStaffForTest(staffId);
  return { staffId, caller: callerAs(aal2Session(staffId)) };
}

describe("admin requests and moderation routes", () => {
  it("lists drafts by status, edits a draft with audit row, and refuses updateDraft once live", async () => {
    const { staffId, caller } = await staffCaller();
    const { campaignId } = await caller.admin.seedCampaign(baseInput());
    createdCampaigns.push(campaignId);

    const draftPage = await caller.admin.requests.list({ status: "draft" });
    expect(draftPage.items.some((r) => r.campaignId === campaignId)).toBe(true);

    const updated = await caller.admin.requests.updateDraft({
      ...baseInput({ description: "Updated draft description", slots: 6 }),
      campaignId,
    });
    expect(updated).toEqual({ campaignId });

    const detail = await caller.admin.requests.get({ campaignId });
    expect(detail.request.description).toBe("Updated draft description");
    expect(detail.request.slots).toBe(6);

    const updateAudits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "request.update"), eq(adminAudit.targetId, campaignId)));
    expect(updateAudits).toHaveLength(1);
    expect(updateAudits[0]).toMatchObject({ actorId: staffId, result: "ok" });

    await caller.admin.advanceCampaign({ campaignId, expectedStatus: "draft" });

    // Calling advanceCampaign with a stale expectedStatus must return CONFLICT and write no second audit
    await expect(
      caller.admin.advanceCampaign({ campaignId, expectedStatus: "draft" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const advanceAudits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "request.advance"), eq(adminAudit.targetId, campaignId)));
    expect(advanceAudits).toHaveLength(1);

    await expect(
      caller.admin.requests.updateDraft({
        ...baseInput({ description: "Should fail because live" }),
        campaignId,
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("returns conservative ranks on admin.requests.get once voting has started", async () => {
    const { caller } = await staffCaller();
    const { campaignId } = await caller.admin.seedCampaign(baseInput());
    createdCampaigns.push(campaignId);
    await caller.admin.advanceCampaign({ campaignId, expectedStatus: "draft" });
    await caller.admin.advanceCampaign({ campaignId, expectedStatus: "live" });

    const p1 = randomUUID();
    const p2 = randomUUID();
    createdPlayers.push(p1, p2);
    await db.insert(players).values([
      { id: p1, handle: "Artist High" },
      { id: p2, handle: "Artist Low" },
    ]);

    const [high] = await db
      .insert(adEntries)
      .values({
        campaignId,
        playerId: p1,
        strokes: makeFakeDrawing(1),
        moderationState: "approved",
        mu: 35,
        sigma: 3,
      })
      .returning({ id: adEntries.id });
    const [low] = await db
      .insert(adEntries)
      .values({
        campaignId,
        playerId: p2,
        strokes: makeFakeDrawing(2),
        moderationState: "approved",
        mu: 20,
        sigma: 5,
      })
      .returning({ id: adEntries.id });

    const detail = await caller.admin.requests.get({ campaignId });
    const highEntry = detail.entries.find((e) => e.adId === high?.id);
    const lowEntry = detail.entries.find((e) => e.adId === low?.id);
    expect(highEntry?.rank).toBe(1);
    expect(lowEntry?.rank).toBe(2);
  });

  it("reviewReports returns cursor page with campaignId and latestReportAt, and restoreAd audits and restores", async () => {
    const { staffId, caller } = await staffCaller();
    const { campaignId } = await caller.admin.seedCampaign(baseInput());
    createdCampaigns.push(campaignId);

    const artist = randomUUID();
    const reporter = randomUUID();
    createdPlayers.push(artist, reporter);
    await db.insert(players).values([
      { id: artist, handle: "Queue Artist" },
      { id: reporter, handle: "Queue Reporter" },
    ]);

    const [hidden] = await db
      .insert(adEntries)
      .values({
        campaignId,
        playerId: artist,
        strokes: makeFakeDrawing(9),
        moderationState: "hidden",
      })
      .returning({ id: adEntries.id });
    if (!hidden) throw new Error("Missing ad");
    await db.insert(adReports).values({ adId: hidden.id, reporterId: reporter });

    const queue = await caller.admin.reviewReports();
    const found = queue.items.find((item) => item.adId === hidden.id);
    expect(found).toMatchObject({
      adId: hidden.id,
      campaignId,
      reports: 1,
      state: "hidden",
    });
    expect(found?.latestReportAt).toBeTruthy();

    await expect(caller.admin.restoreAd({ adId: hidden.id })).resolves.toEqual({ ok: true });
    const [row] = await db
      .select({ moderationState: adEntries.moderationState })
      .from(adEntries)
      .where(eq(adEntries.id, hidden.id));
    expect(row?.moderationState).toBe("approved");

    const restoreAudits = await db
      .select()
      .from(adminAudit)
      .where(and(eq(adminAudit.action, "entry.restore"), eq(adminAudit.targetId, hidden.id)));
    expect(restoreAudits).toHaveLength(1);
    expect(restoreAudits[0]).toMatchObject({ actorId: staffId, result: "ok" });
  });
});
