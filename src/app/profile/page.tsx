import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ProfileScreen } from "~/features/profile";
import { parseScenario } from "~/features/shop";
import { isShopOpen } from "~/features/shop/server";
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
  // Fixtures are for dev and e2e only (?scenario=, never in production); the shop switch gates this page.
  await connection();
  const production = env.NODE_ENV === "production";
  if (!(await isShopOpen())) notFound();
  const query = await searchParams;
  const scenario = Array.isArray(query.scenario) ? query.scenario[0] : query.scenario;
  return <ProfileScreen scenario={production || !scenario ? undefined : parseScenario(scenario)} />;
}
