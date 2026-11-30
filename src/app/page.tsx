import type { Metadata } from "next";
import { HomeModes } from "~/features/home-hill";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  alternates: { canonical: "/" },
};

export default function Home() {
  // The streak joins here once the profile route exists (task F8); until then the Daily card says the run is ready.
  return <HomeModes siteName={site.name} tagline={site.tagline} />;
}
