import type { Metadata } from "next";
import { connection } from "next/server";
import { cache } from "react";
import {
  DailyPage,
  dailyShareUrl,
  fixtureToday,
  parseSharedDepth,
  SHARED_DEPTH_PARAM,
  utcDate,
} from "~/features/daily-dig";
import { currentFlags } from "~/features/shop/server";
import { pageMetadata } from "~/shared/seo/metadata";
import { dailyResultAlt } from "~/shared/seo/og-template";
import { routeOf } from "~/shared/seo/routes";

const loadToday = cache(async () => {
  // Today depends on the request time, so this page renders per request.
  await connection();
  // The day's themes come from the shared rotation, the same one the server uses. The player's
  // stored rounds are read by the page's port after mount.
  return fixtureToday(utcDate(new Date()));
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** A shared result link (`/daily?depth=187`) previews the depth; the canonical stays `/daily`. */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const today = await loadToday();
  const page = { ...routeOf("/daily"), title: `Daily Dig #${today.dayNumber}` };
  const result = parseSharedDepth((await searchParams)[SHARED_DEPTH_PARAM]);
  if (!result) return pageMetadata(page);
  return pageMetadata({
    ...page,
    image: `/daily/card?${SHARED_DEPTH_PARAM}=${result.metres}`,
    imageAlt: dailyResultAlt(result),
    sharePath: dailyShareUrl(result.metres),
  });
}

export default async function Daily() {
  const today = await loadToday();
  const supportHref = (await currentFlags()).sponsor_page ? "/sponsor" : null;
  return <DailyPage initialToday={today} supportHref={supportHref} />;
}
