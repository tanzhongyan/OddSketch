import type { Metadata } from "next";
import { LiveHomeModes } from "~/features/home-hill";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  alternates: { canonical: "/" },
};

export default function Home() {
  return <LiveHomeModes />;
}
