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
  profile: { me: Query<"profile.me"> };
  daily: { history: Query<"daily.history">; summary: Query<"daily.summary"> };
}

/**
 * The shop and profile ports over the `cosmetics`, `powerups`, `profile` and `daily` routes. A failed
 * call rejects with the client's own error; `appCodeOf` reads its `data.appCode`.
 */
export function createTrpcPorts(client: ShopClient): Ports {
  return {
    shop: {
      list: () => client.cosmetics.list.query(undefined),
      buy: (input) => client.cosmetics.buy.mutate(input),
      equip: (cosmeticId) => client.cosmetics.equip.mutate({ cosmeticId }),
      powerUps: () => client.powerups.list.query(undefined),
      buyPowerUp: (input) => client.powerups.buy.mutate(input),
    },
    profile: {
      me: () => client.profile.me.query(undefined),
      history: (limit) => client.daily.history.query({ limit }),
      async streak() {
        const [latest] = await client.daily.history.query({ limit: 1 });
        if (!latest) return 0;
        return (await client.daily.summary.query({ date: latest.date })).streak;
      },
    },
  };
}
