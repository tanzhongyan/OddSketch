import type { Metadata } from "next";
import { connection } from "next/server";
import { cache } from "react";
import { DailyPage, fixtureToday, ROUND_MS, utcDate } from "~/features/daily-dig";
import { currentFlags } from "~/features/shop/server";
import { site } from "~/shared/config/site";

const loadToday = cache(async () => {
  // Today depends on the request time, so this page renders per request.
  await connection();
  // The day's themes come from the shared rotation, the same one the server uses. The player's
  // stored rounds are read by the page's port after mount.
  return fixtureToday(utcDate(new Date()));
});

export async function generateMetadata(): Promise<Metadata> {
  const today = await loadToday();
  return {
    title: `Daily Dig #${today.dayNumber}`,
    description: `Seven ${ROUND_MS / 1000}-second doodles. See how deep you dig on ${site.name}.`,
    alternates: { canonical: "/daily" },
  };
}

export default async function Daily() {
  const today = await loadToday();
  const supportHref = (await currentFlags()).sponsor_page ? "/sponsor" : null;
  return <DailyPage initialToday={today} supportHref={supportHref} />;
}
