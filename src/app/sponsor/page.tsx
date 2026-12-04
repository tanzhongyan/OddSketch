import { connection } from "next/server";
import { AdvertiserSection } from "~/features/ad-bounties";
import { shopFlagFromQuery } from "~/features/shop";
import { currentFlags } from "~/features/shop/server";
import { parseSponsorScenario, SponsorClosed, SponsorPage } from "~/features/sponsor";
import { env } from "~/shared/config/env";
import { site } from "~/shared/config/site";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/sponsor"));

type Query = Promise<Record<string, string | string[] | undefined>>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Sponsor({ searchParams }: { searchParams: Query }) {
  await connection();
  const query = await searchParams;
  const production = env.NODE_ENV === "production";
  const open = shopFlagFromQuery(query.flag, production) ?? (await currentFlags()).sponsor_page;
  return (
    <>
      {open ? (
        <SponsorPage
          scenario={
            production || !query.scenario ? undefined : parseSponsorScenario(first(query.scenario))
          }
          sessionId={first(query.checkout) === "done" ? (first(query.session_id) ?? null) : null}
        />
      ) : (
        <SponsorClosed />
      )}
      <AdvertiserSection email={site.legal.contactEmail} />
    </>
  );
}
