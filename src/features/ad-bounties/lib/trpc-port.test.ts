import { routeContract, routeFixtures } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { createTrpcRequestsPort, type RequestsClient } from "./trpc-port";

const procedure = <T>(value: T) => ({
  query: vi.fn(async (_input?: unknown) => value),
  mutate: vi.fn(async (_input?: unknown) => value),
});

function fakeClient() {
  return {
    ads: {
      list: procedure(routeFixtures["ads.list"]),
      submit: procedure(routeFixtures["ads.submit"]),
      report: procedure(routeFixtures["ads.report"]),
      view: procedure(routeFixtures["ads.view"]),
    },
    votes: {
      duel: procedure(routeFixtures["votes.duel"]),
      cast: procedure(routeFixtures["votes.cast"]),
    },
    admin: {
      reviewReports: procedure(routeFixtures["admin.reviewReports"]),
      approveAd: procedure(routeFixtures["admin.approveAd"]),
      rejectAd: procedure(routeFixtures["admin.rejectAd"]),
      hideAd: procedure(routeFixtures["admin.hideAd"]),
    },
  };
}

const ids = {
  campaign: routeFixtures["votes.duel"].done ? "" : routeFixtures["votes.duel"].campaignId,
  left: routeFixtures["votes.duel"].done ? "" : routeFixtures["votes.duel"].left.adId,
  right: routeFixtures["votes.duel"].done ? "" : routeFixtures["votes.duel"].right.adId,
};

describe("createTrpcRequestsPort", () => {
  it("returns outputs that parse against the contract", async () => {
    const client = fakeClient();
    const port = createTrpcRequestsPort(client as unknown as RequestsClient);
    expect(routeContract["ads.list"].output.safeParse(await port.billboard({})).success).toBe(true);
    expect(await port.duel({ campaignId: ids.campaign, skip: [] })).toEqual(
      routeFixtures["votes.duel"],
    );
    expect(
      await port.cast({ campaignId: ids.campaign, winnerId: ids.left, loserId: ids.right }),
    ).toEqual({
      ok: true,
    });
    expect(await port.report({ adId: ids.left })).toEqual({ ok: true });
  });

  it("reports a view of a pinned drawing through ads.view", async () => {
    const client = fakeClient();
    const port = createTrpcRequestsPort(client as unknown as RequestsClient);
    const input = { slotId: "home-billboard", adEntryId: ids.left };
    expect(await port.viewAd(input)).toEqual(routeFixtures["ads.view"]);
    expect(client.ads.view.mutate.mock.calls).toEqual([[input]]);
  });

  it("sends no input for the whole board and the id for one Request", async () => {
    const client = fakeClient();
    const port = createTrpcRequestsPort(client as unknown as RequestsClient);
    await port.billboard({});
    await port.billboard({ campaignId: ids.campaign });
    expect(client.ads.list.query.mock.calls).toEqual([[undefined], [{ campaignId: ids.campaign }]]);
  });

  it("submits a drawing as plain stroke tuples", async () => {
    const client = fakeClient();
    const port = createTrpcRequestsPort(client as unknown as RequestsClient);
    const strokes = routeFixtures["votes.duel"].done
      ? []
      : routeFixtures["votes.duel"].left.strokes;
    expect(await port.submit({ campaignId: ids.campaign, strokes })).toEqual(
      routeFixtures["ads.submit"],
    );
    expect(client.ads.submit.mutate).toHaveBeenCalledWith({ campaignId: ids.campaign, strokes });
  });

  it("passes a failed call through untouched so screens read data.code and data.appCode", async () => {
    const client = fakeClient();
    const failure = Object.assign(new Error("raw server text"), {
      data: { code: "CONFLICT", appCode: "vote_cap_reached" },
    });
    client.votes.cast.mutate.mockRejectedValueOnce(failure);
    const port = createTrpcRequestsPort(client as unknown as RequestsClient);
    await expect(
      port.cast({ campaignId: ids.campaign, winnerId: ids.left, loserId: ids.right }),
    ).rejects.toBe(failure);
  });

  it("maps the admin queue to the placeholder queue shape", async () => {
    const client = fakeClient();
    const port = createTrpcRequestsPort(client as unknown as RequestsClient);
    const queue = await port.reviewReports();
    const first = routeFixtures["admin.reviewReports"].items[0];
    expect(queue[0]).toEqual({
      adId: first?.adId,
      reports: first?.reports,
      state: first?.state,
      strokes: first?.strokes,
    });
    await port.approve({ adId: ids.left });
    await port.reject({ adId: ids.left });
    await port.hide({ adId: ids.left });
    expect(client.admin.hideAd.mutate).toHaveBeenCalledWith({ adId: ids.left });
  });
});
