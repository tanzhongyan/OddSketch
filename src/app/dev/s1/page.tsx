import { notFound } from "next/navigation";
import { S1Benchmark } from "~/features/doodle-recognition";
import { env } from "~/shared/config/env";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/dev"));

export default function SpikeS1() {
  if (env.NODE_ENV === "production") notFound();
  return <S1Benchmark />;
}
