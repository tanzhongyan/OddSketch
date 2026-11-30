import type { Metadata } from "next";
import { DEMO_DAILY, DEMO_REQUEST, DEMO_ROOMS, FRESH_DAILY, HomeModes } from "~/features/home-hill";
import { env } from "~/shared/config/env";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  alternates: { canonical: "/" },
};

export default function Home() {
  // The live lobby, today's dig and the open Request are not wired to home yet, so production shows
  // the empty hill and every other build shows the prototype's demo content.
  const demo = env.NODE_ENV !== "production";
  return (
    <HomeModes
      daily={demo ? DEMO_DAILY : FRESH_DAILY}
      rooms={demo ? DEMO_ROOMS : []}
      request={demo ? DEMO_REQUEST : null}
    />
  );
}
