/**
 * Offline prompt-tiers pipeline CLI.
 * Usage: bun scripts/prompt-tiers/index.ts build [--dry-run]
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type BuildInputs, buildPromptData, formatReport, type RawTheme } from "./build";
import type { RankedEntry } from "./rank-prompt";
import type { NeighbourSwap } from "./review";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DATA_DIR = path.join(import.meta.dirname, "data");
const OUTPUT_PATH = path.join(ROOT, "packages/shared/contract/prompt-data.ts");

function readJson<T>(filename: string): T {
  return JSON.parse(readFileSync(path.join(DATA_DIR, filename), "utf8")) as T;
}

export function loadPipelineInputs(): BuildInputs {
  const themesFile = readJson<{ excluded: string[]; themes: RawTheme[] }>("themes.json");
  const frequencyFile = readJson<{ wordfreqVersion: string; scores: Record<string, number> }>(
    "frequency.json",
  );
  const rankingFile = readJson<{
    model: string;
    date: string;
    rankings: Record<string, RankedEntry[]>;
  }>("llm-ranking.json");
  const reviewFile = readJson<{ swaps: Record<string, NeighbourSwap[]> }>("review.json");
  const ratesFile = readJson<{ sampleSize: number; rates: Record<string, number> }>(
    "recognised-rates.json",
  );

  return {
    themes: themesFile.themes,
    excluded: themesFile.excluded,
    frequency: frequencyFile.scores,
    wordfreqVersion: frequencyFile.wordfreqVersion,
    llmModel: rankingFile.model,
    date: rankingFile.date,
    rankings: rankingFile.rankings,
    reviewSwaps: reviewFile.swaps,
    recognisedRates: ratesFile.rates,
    sampleSize: ratesFile.sampleSize,
  };
}

function main(): number {
  const args = process.argv.slice(2);
  const command = args[0] ?? "build";
  const dryRun = args.includes("--dry-run");

  if (command !== "build") {
    process.stderr.write(
      `Unknown command "${command}". Usage: bun scripts/prompt-tiers/index.ts build [--dry-run]\n`,
    );
    return 2;
  }

  const inputs = loadPipelineInputs();
  const result = buildPromptData(inputs);
  process.stdout.write(`${formatReport(result)}\n`);

  if (!result.ok) {
    return 1;
  }

  if (!dryRun) {
    writeFileSync(OUTPUT_PATH, result.source, "utf8");
    process.stdout.write(`Wrote ${OUTPUT_PATH}\n`);
  }
  return 0;
}

if (import.meta.main) {
  process.exit(main());
}
