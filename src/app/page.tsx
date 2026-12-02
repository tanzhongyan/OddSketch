import type { Metadata } from "next";
import { connection } from "next/server";
import { LiveHomeModes } from "~/features/home-hill";
import { currentFlags } from "~/features/shop/server";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  alternates: { canonical: "/" },
};

export default async function Home() {
  await connection();
  const supportHref = currentFlags().sponsor_page ? "/sponsor" : null;
  return <LiveHomeModes supportHref={supportHref} />;
}
