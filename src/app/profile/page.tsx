import type { Metadata } from "next";
import { ProfileScreen } from "~/features/profile";
import { parseScenario } from "~/features/shop";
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
  const query = await searchParams;
  const scenario = Array.isArray(query.scenario) ? query.scenario[0] : query.scenario;
  return (
    <ProfileScreen scenario={env.NODE_ENV === "production" ? undefined : parseScenario(scenario)} />
  );
}
