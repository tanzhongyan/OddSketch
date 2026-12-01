import type { Guess } from "./types";

/** Spike S1 pass bars from docs/product/tech-stack.md. */
export const S1_BARS = {
  top3Rate: 0.8,
  modelBytes: 10 * 1024 * 1024,
  inferenceMs: 50,
  doodles: 200,
} as const;

/** The vector input is what the game uses; the raster input of the canvas pixels is the reference. */
export type InputKind = "vector" | "raster";

/** One bench doodle run through one input kind: the intended label, the answer and the time. */
export interface BenchmarkSample {
  label: string;
  guesses: Guess[];
  ms: number;
}

export interface BenchmarkSummary {
  kind: InputKind;
  doodles: number;
  top1Hits: number;
  top3Hits: number;
  top1Rate: number;
  top3Rate: number;
  medianMs: number;
  p95Ms: number;
}

/** Nearest-rank percentile of `values`, with `p` from 0 to 1. Empty input gives 0. */
export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil(p * sorted.length)));
  return sorted[rank - 1] as number;
}

/** Tallies how often each doodle's own label is the top guess and within the top 3, plus timing. */
export function summarizeBenchmark(
  kind: InputKind,
  samples: readonly BenchmarkSample[],
): BenchmarkSummary {
  const times = samples.map((sample) => sample.ms);
  const top1Hits = samples.filter((sample) => sample.guesses[0]?.label === sample.label).length;
  const top3Hits = samples.filter((sample) =>
    sample.guesses.slice(0, 3).some((guess) => guess.label === sample.label),
  ).length;
  const rate = (hits: number) => (samples.length === 0 ? 0 : hits / samples.length);
  return {
    kind,
    doodles: samples.length,
    top1Hits,
    top3Hits,
    top1Rate: rate(top1Hits),
    top3Rate: rate(top3Hits),
    medianMs: percentile(times, 0.5),
    p95Ms: percentile(times, 0.95),
  };
}

export interface BenchmarkVerdict {
  top3: boolean;
  size: boolean;
  speed: boolean;
  enoughDoodles: boolean;
}

/** Checks a summary against each pass bar. Spike S1 judges the vector input. */
export function judgeBenchmark(summary: BenchmarkSummary, modelBytes: number): BenchmarkVerdict {
  return {
    top3: summary.top3Rate >= S1_BARS.top3Rate,
    size: modelBytes < S1_BARS.modelBytes,
    speed: summary.medianMs < S1_BARS.inferenceMs,
    enoughDoodles: summary.doodles >= S1_BARS.doodles,
  };
}
