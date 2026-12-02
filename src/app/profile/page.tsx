import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProfileScreen } from "~/features/profile";
import { isShopEnabled, parseScenario } from "~/features/shop";
import { env } from "~/shared/config/env";

export const metadata: Metadata = {
  title: "Profile",
  description: "Your points, streak, daily history and cosmetics.",
  alternates: { canonical: "/profile" },
};

export default async function Profile({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Fixture data stays out of production until the real port exists; the shop switch also gates this page.
  await connection();
  const production = env.NODE_ENV === "production";
  if (!isShopEnabled({ override: env.FEATURE_FLAGS_OVERRIDE, production })) notFound();
  const query = await searchParams;
  const scenario = Array.isArray(query.scenario) ? query.scenario[0] : query.scenario;
  return <ProfileScreen scenario={production || !scenario ? undefined : parseScenario(scenario)} />;
}
