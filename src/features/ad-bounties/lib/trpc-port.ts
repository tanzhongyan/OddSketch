import type { RouteInput, RouteOutput, RoutePath } from "@repo/shared/contract";
import type { ReportedAd } from "../types";
import type { RequestsPort } from "./requests-port";

type Query<P extends RoutePath> = { query(input: RouteInput<P>): Promise<RouteOutput<P>> };
type Mutation<P extends RoutePath> = { mutate(input: RouteInput<P>): Promise<RouteOutput<P>> };

/** The slice of the tRPC client this port calls; the real client from `useTRPCClient` fits it. */
export interface RequestsClient {
  ads: {
    list: Query<"ads.list">;
    submit: Mutation<"ads.submit">;
    report: Mutation<"ads.report">;
    view: Mutation<"ads.view">;
  };
  votes: { duel: Query<"votes.duel">; cast: Mutation<"votes.cast"> };
  admin: {
    reviewReports: Query<"admin.reviewReports">;
    approveAd: Mutation<"admin.approveAd">;
    rejectAd: Mutation<"admin.rejectAd">;
    hideAd: Mutation<"admin.hideAd">;
  };
}

/**
 * The RequestsPort over the `ads`, `votes` and `admin` routes. A failed call rejects with the
 * client's own error, which already carries `data.code` and `data.appCode`.
 */
export function createTrpcRequestsPort(client: RequestsClient): RequestsPort {
  return {
    billboard: ({ campaignId }) => client.ads.list.query(campaignId ? { campaignId } : undefined),
    // The canvas hands over readonly points; the contract input wants plain tuples.
    submit: ({ campaignId, strokes }) =>
      client.ads.submit.mutate({
        campaignId,
        strokes: strokes.map((stroke) => ({
          color: stroke.color,
          size: stroke.size,
          points: stroke.points.map(([x, y, t]) => [x, y, t] as [number, number, number]),
        })),
      }),
    duel: ({ campaignId, skip }) => client.votes.duel.query({ campaignId, skip }),
    cast: (input) => client.votes.cast.mutate(input),
    report: (input) => client.ads.report.mutate(input),
    viewAd: (input) => client.ads.view.mutate(input),
    // shortcut: the first page of the queue only; the admin console pages it with its own hook.
    reviewReports: async (): Promise<ReportedAd[]> => {
      const page = await client.admin.reviewReports.query(undefined);
      return page.items.map(({ adId, reports, state, strokes }) => ({
        adId,
        reports,
        state,
        strokes,
      }));
    },
    approve: (input) => client.admin.approveAd.mutate(input),
    reject: (input) => client.admin.rejectAd.mutate(input),
    hide: (input) => client.admin.hideAd.mutate(input),
  };
}
