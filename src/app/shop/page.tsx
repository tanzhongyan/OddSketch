import type { Metadata } from "next";
import { connection } from "next/server";
import {
  isShopEnabled,
  parseScenario,
  ShopClosed,
  ShopScreen,
  shopFlagFromQuery,
} from "~/features/shop";
import { env } from "~/shared/config/env";

export const metadata: Metadata = {
  title: "Shop",
  description: "Spend your points on tools, characters, pens and frames.",
  alternates: { canonical: "/shop" },
};

type Query = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Shop({ searchParams }: { searchParams: Query }) {
  // The flag is read per request so a flipped switch takes effect without a rebuild.
  await connection();
  const query = await searchParams;
  const production = env.NODE_ENV === "production";
  const open =
    shopFlagFromQuery(query.flag, production) ??
    isShopEnabled({ override: env.FEATURE_FLAGS_OVERRIDE, production });
  if (!open) return <ShopClosed />;
  return (
    <ShopScreen
      scenario={production || !query.scenario ? undefined : parseScenario(first(query.scenario))}
      resumeRedeemId={first(query.redeem) ?? null}
    />
  );
}
