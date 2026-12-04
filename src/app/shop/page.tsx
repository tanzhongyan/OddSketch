import { connection } from "next/server";
import { parseScenario, ShopClosed, ShopScreen, shopFlagFromQuery } from "~/features/shop";
import { isShopOpen } from "~/features/shop/server";
import { env } from "~/shared/config/env";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/shop"));

type Query = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Shop({ searchParams }: { searchParams: Query }) {
  // The flag is read per request so a flipped switch takes effect without a rebuild.
  await connection();
  const query = await searchParams;
  const production = env.NODE_ENV === "production";
  const open = shopFlagFromQuery(query.flag, production) ?? (await isShopOpen());
  if (!open) return <ShopClosed />;
  return (
    <ShopScreen
      scenario={production || !query.scenario ? undefined : parseScenario(first(query.scenario))}
      resumeRedeemId={first(query.redeem) ?? null}
    />
  );
}
