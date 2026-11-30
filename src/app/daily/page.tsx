import type { Metadata } from "next";
import { connection } from "next/server";
import { cache } from "react";
import { DailyPage, fixtureToday, utcDate } from "~/features/daily-dig";
import { site } from "~/shared/config/site";

const loadToday = cache(async () => {
  // Today depends on the request time, so this page renders per request.
  await connection();
  return fixtureToday(utcDate(new Date()));
});

export async function generateMetadata(): Promise<Metadata> {
  const today = await loadToday();
  return {
    title: `Daily Dig #${today.dayNumber}`,
    description: `Seven 20-second doodles. See how deep you dig on ${site.name}.`,
    alternates: { canonical: "/daily" },
  };
}

export default async function Daily() {
  return <DailyPage initialToday={await loadToday()} />;
}
