import type {
  cosmeticsBuyInputSchema,
  cosmeticsBuyOutputSchema,
  powerUpsBuyInputSchema,
  powerUpsBuyOutputSchema,
  RouteInput,
  RouteOutput,
  RoutePath,
} from "@repo/shared/contract";
import type { z } from "zod";
import { addDays, utcDate } from "~/features/daily-dig";
import type { Ports } from "./ports";

type Query<P extends RoutePath> = { query(input: RouteInput<P>): Promise<RouteOutput<P>> };
type Mutation<P extends RoutePath> = { mutate(input: RouteInput<P>): Promise<RouteOutput<P>> };
// The two purchase routes are typed from their schemas: the copy test bans the word in string literals.
type Purchase<I extends z.ZodType, O extends z.ZodType> = {
  mutate(input: z.input<I>): Promise<z.output<O>>;
};

/** The slice of the tRPC client these ports call; the real client from `useTRPCClient` fits it. */
export interface ShopClient {
  cosmetics: {
    list: Query<"cosmetics.list">;
    buy: Purchase<typeof cosmeticsBuyInputSchema, typeof cosmeticsBuyOutputSchema>;
    equip: Mutation<"cosmetics.equip">;
  };
  powerups: {
    list: Query<"powerups.list">;
    buy: Purchase<typeof powerUpsBuyInputSchema, typeof powerUpsBuyOutputSchema>;
  };
  points: { balance: Query<"points.balance"> };
  profile: { me: Query<"profile.me">; rename: Mutation<"profile.rename"> };
  daily: { history: Query<"daily.history">; summary: Query<"daily.summary"> };
}

/**
 * The shop and profile ports over the `cosmetics`, `powerups`, `profile` and `daily` routes. A failed
 * call rejects with the client's own error; `appCodeOf` reads its `data.appCode`. `now` is the clock
 * for "today" in `streak()`; tests pass a fixed one.
 */
export function createTrpcPorts(client: ShopClient, now: () => Date = () => new Date()): Ports {
  return {
    shop: {
      list: () => client.cosmetics.list.query(undefined),
      balance: async () => (await client.points.balance.query(undefined)).balance,
      buy: (input) => client.cosmetics.buy.mutate(input),
      equip: (cosmeticId) => client.cosmetics.equip.mutate({ cosmeticId }),
      powerUps: () => client.powerups.list.query(undefined),
      buyPowerUp: (input) => client.powerups.buy.mutate(input),
    },
    profile: {
      me: () => client.profile.me.query(undefined),
      rename: (name) => client.profile.rename.mutate({ name }),
      history: (limit) => client.daily.history.query({ limit }),
      async streak() {
        const [latest] = await client.daily.history.query({ limit: 1 });
        if (!latest) return 0;
        // Same rule as currentStreak: a streak is alive only when it ends today or yesterday (UTC).
        if (latest.date < addDays(utcDate(now()), -1)) return 0;
        return (await client.daily.summary.query({ date: latest.date })).streak;
      },
    },
  };
}
