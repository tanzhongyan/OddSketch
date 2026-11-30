import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { S1Benchmark } from "~/features/doodle-recognition";
import { env } from "~/shared/config/env";

export const metadata: Metadata = { title: "Spike S1", robots: { index: false } };

export default function SpikeS1() {
  if (env.NODE_ENV === "production") notFound();
  return <S1Benchmark />;
}
