import type { RouteInput, RouteOutput, RoutePath } from "@repo/shared/contract";
import type { RunResult, RunSummary, RunToday, Tier } from "./model";
import { TIERS } from "./model";
import type { DailyRunPort } from "./port";

type Query<P extends RoutePath> = { query(input: RouteInput<P>): Promise<RouteOutput<P>> };
type Mutation<P extends RoutePath> = { mutate(input: RouteInput<P>): Promise<RouteOutput<P>> };

/** The slice of the tRPC client this port calls; the real client from `useTRPCClient` fits it. */
export interface RunClient {
  daily: {
    today: Query<"daily.today">;
    submit: Mutation<"daily.submit">;
    distribution: Query<"daily.distribution">;
    summary: Query<"daily.summary">;
  };
}

/** The wire tier is 1 to 6; the model names it. */
function tierName(tier: number | null): Tier | null {
  return tier === null ? null : (TIERS[tier - 1] ?? null);
}

const toResult = (wire: RouteOutput<"daily.submit">): RunResult => ({
  ...wire,
  tier: tierName(wire.tier),
});

/**
 * The DailyRunPort over the `daily` routes. A failed call rejects with the client's own error, so
 * the retry rules of `submit-outcome` read its `data.code` as they do today.
 */
export function createTrpcRunPort(client: RunClient): DailyRunPort {
  return {
    async today(): Promise<RunToday> {
      const wire = await client.daily.today.query(undefined);
      return { ...wire, rounds: wire.rounds.map(toResult) };
    },
    async submit(input) {
      // The canvas hands over readonly points; the contract input wants plain tuples.
      const drawing = input.drawing.map((stroke) => ({
        color: stroke.color,
        size: stroke.size,
        points: stroke.points.map(([x, y, t]) => [x, y, t] as [number, number, number]),
      }));
      return toResult(await client.daily.submit.mutate({ ...input, drawing }));
    },
    distribution: (input) => client.daily.distribution.query(input),
    async summary(input): Promise<RunSummary> {
      const wire = await client.daily.summary.query(input);
      return {
        ...wire,
        rounds: wire.rounds.map((round) => ({ ...round, tier: tierName(round.tier) })),
      };
    },
  };
}
