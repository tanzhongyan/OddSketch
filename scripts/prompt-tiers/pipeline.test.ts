import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CLASS_MIN_RECOGNISED_RATE,
  CREDIT_LINE,
  EXCLUDED_CLASSES,
  THEMES,
  tierForRank,
} from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { ROTATION_MAX_SALT } from "~/features/daily-dig";
import {
  type BuildInputs,
  buildPromptData,
  formatReport,
  MIN_MAIN_THEMES,
  MIN_SPOOKY_THEMES,
  MIN_WILDCARD_THEMES,
  type RawTheme,
} from "./build";
import { checkRotation } from "./check-rotation";
import { filterClasses } from "./filter";
import { parseRanking, rankPrompt, resolveRanking } from "./rank-prompt";
import {
  RECOGNISED_SAMPLE_SIZE,
  recognisedRateFromLines,
  recognisedRates,
} from "./recognised-rates";
import { applyReview } from "./review";

const DATA_DIR = path.resolve(import.meta.dirname, "data");

function loadCommittedFrequency() {
  return JSON.parse(readFileSync(path.join(DATA_DIR, "frequency.json"), "utf8")) as {
    wordfreqVersion: string;
    scores: Record<string, number>;
  };
}

function loadTestInputs(): BuildInputs {
  const themesFile = JSON.parse(readFileSync(path.join(DATA_DIR, "themes.json"), "utf8")) as {
    excluded: string[];
    themes: RawTheme[];
  };
  const frequencyFile = loadCommittedFrequency();
  const reviewFile = JSON.parse(readFileSync(path.join(DATA_DIR, "review.json"), "utf8")) as {
    swaps: Record<string, [string, string][]>;
  };

  const rankings = Object.fromEntries(themesFile.themes.map((t) => [t.id, t.classes]));
  const rates: Record<string, number> = {};
  for (const theme of themesFile.themes) {
    for (const label of theme.classes) {
      rates[label] = 0.9;
    }
  }

  return {
    themes: themesFile.themes,
    excluded: themesFile.excluded,
    frequency: frequencyFile.scores,
    wordfreqVersion: frequencyFile.wordfreqVersion,
    llmModel: "test-fixture-model",
    date: "2026-12-01",
    rankings,
    reviewSwaps: reviewFile.swaps,
    recognisedRates: rates,
    sampleSize: RECOGNISED_SAMPLE_SIZE,
  };
}

describe("stage b: rankPrompt and parseRanking", () => {
  const theme: RawTheme = {
    id: "spk-storm",
    pool: "spooky",
    mood: "spooky",
    prompt: "Stormy night out there",
    difficulty: "easy",
    use: "DG",
    classes: ["moon", "star", "lightning", "cloud", "tree"],
  };

  it("formats a prompt listing the theme prompt, classes, and frequency prior", () => {
    const text = rankPrompt(theme, { moon: 4.5, star: 4.9, lightning: 3.8, cloud: 4.2, tree: 4.7 });
    expect(text).toContain("Stormy night out there");
    expect(text).toContain("moon");
    expect(text).toContain("4.9");
  });

  it("parses a valid permutation and rejects missing, extra, or repeated classes", () => {
    expect(parseRanking(theme, "1. star\n2. moon\n3. cloud\n4. lightning\n5. tree")).toEqual([
      "star",
      "moon",
      "cloud",
      "lightning",
      "tree",
    ]);
    expect(
      parseRanking(theme, JSON.stringify(["tree", "cloud", "lightning", "star", "moon"])),
    ).toEqual(["tree", "cloud", "lightning", "star", "moon"]);

    // Missing class
    expect(() => parseRanking(theme, "star\nmoon\ncloud\nlightning")).toThrow();
    // Extra class
    expect(() => parseRanking(theme, "star\nmoon\ncloud\nlightning\ntree\ncat")).toThrow();
    // Repeated class
    expect(() => parseRanking(theme, "star\nstar\ncloud\nlightning\ntree")).toThrow();
  });

  it("breaks language-model ties using the frequency prior (higher commonness first)", () => {
    const resolved = resolveRanking(theme, ["moon", ["lightning", "star", "cloud"], "tree"], {
      moon: 4.0,
      lightning: 3.1,
      star: 5.2,
      cloud: 4.4,
      tree: 4.8,
    });
    expect(resolved).toEqual(["moon", "star", "cloud", "lightning", "tree"]);
  });
});

describe("stage c: applyReview", () => {
  it("swaps only listed neighbours and throws on non-neighbours or unknown labels", () => {
    const base = ["moon", "star", "lightning", "cloud", "tree"];
    expect(applyReview(base, [["star", "lightning"]])).toEqual([
      "moon",
      "lightning",
      "star",
      "cloud",
      "tree",
    ]);
    expect(
      applyReview(base, [
        ["moon", "star"],
        ["cloud", "tree"],
      ]),
    ).toEqual(["star", "moon", "lightning", "tree", "cloud"]);

    // Non-neighbours rejected
    expect(() => applyReview(base, [["moon", "tree"]])).toThrow(/neighbour/i);
    // Unknown label rejected
    expect(() => applyReview(base, [["moon", "cat"]])).toThrow();
  });
});

describe("stage d: recognisedRates and filterClasses", () => {
  it("computes recognised share up to RECOGNISED_SAMPLE_SIZE", () => {
    const lines = [
      JSON.stringify({ recognized: true }),
      JSON.stringify({ recognized: true }),
      JSON.stringify({ recognized: false }),
      JSON.stringify({ recognized: true }),
      JSON.stringify({ recognized: true }),
    ];
    expect(RECOGNISED_SAMPLE_SIZE).toBeGreaterThan(0);
    expect(recognisedRateFromLines(lines, 5)).toBe(0.8);
    expect(recognisedRateFromLines(lines, 3)).toBeCloseTo(2 / 3);
  });

  it("counts a trailing NDJSON line without a final newline when streaming", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(
          encoder.encode(
            `${JSON.stringify({ recognized: true })}\n${JSON.stringify({ recognized: false })}`,
          ),
        );
        controller.close();
      },
    });
    const rates = await recognisedRates(["cat"], {
      sampleSize: 5,
      fetcher: async () => new Response(body, { status: 200 }),
    });
    expect(rates.cat).toBe(0.5);
  });

  it("drops classes below 0.80 (0.79) and keeps 0.80", () => {
    const result = filterClasses(
      ["a", "b", "c", "d", "e", "f"],
      { a: 0.95, b: 0.8, c: 0.79, d: 0.91, e: 0.85, f: 0.6 },
      CLASS_MIN_RECOGNISED_RATE,
    );
    expect(result.kept).toEqual(["a", "b", "d", "e"]);
    expect(result.dropped).toEqual([
      { label: "c", rate: 0.79 },
      { label: "f", rate: 0.6 },
    ]);
  });
});

describe("stage e & f: buildPromptData, floors, determinism, and report", () => {
  it("frequency.json contains real wordfreq Zipf scores rather than synthetic placeholders", () => {
    const freq = loadCommittedFrequency();
    expect(freq.wordfreqVersion).not.toMatch(/^baseline-/);
    expect(freq.wordfreqVersion).not.toBe("unknown");
    expect(Object.keys(freq.scores)).toHaveLength(328);
    expect(freq.scores.apple).toBeGreaterThan(freq.scores.asparagus ?? 0);
  });

  it("builds byte-identical output on repeated runs with fixture data and valid header/report", () => {
    const inputs = loadTestInputs();
    expect(inputs.themes).toHaveLength(120);
    expect(inputs.excluded).toEqual([...EXCLUDED_CLASSES]);

    const first = buildPromptData(inputs, { checkUntil: "2027-12-31" });
    const second = buildPromptData(inputs, { checkUntil: "2027-12-31" });

    expect(first.ok).toBe(true);
    expect(first.failures).toEqual([]);
    expect(first.source).toBe(second.source);

    // Header comment records model name, date, sample size, wordfreq version, and CC BY 4.0 credit
    expect(first.source).toContain(`Model: ${inputs.llmModel}`);
    expect(first.source).toContain(`Date: ${inputs.date}`);
    expect(first.source).toContain(`Sample size: ${inputs.sampleSize}`);
    expect(first.source).toContain(`wordfreq: ${inputs.wordfreqVersion}`);
    expect(first.source).toContain(CREDIT_LINE);

    // Report lists pool sizes, dropped classes, under-min themes, and largest salt
    const report = formatReport(first);
    expect(report).toContain("main: 100");
    expect(report).toContain("spooky: 16");
    expect(report).toContain("wildcard: 4");
    expect(report).toContain("Largest salt:");
    expect(first.rotation.maxSalt).toBeLessThanOrEqual(ROTATION_MAX_SALT);
  });

  it("assigns tiers using the remaining count after stage d filtering", () => {
    const inputs = loadTestInputs();
    const firstTheme = inputs.themes[0];
    if (!firstTheme) throw new Error("expected first theme");
    const dropLabel = firstTheme.classes[0];
    if (!dropLabel) throw new Error("expected first class");

    const modified: BuildInputs = {
      ...inputs,
      recognisedRates: { ...inputs.recognisedRates, [dropLabel]: 0.79 },
    };
    const result = buildPromptData(modified, { checkUntil: "2026-03-01" });
    const rebuilt = result.themes.find((t) => t.id === firstTheme.id);
    expect(rebuilt).toBeDefined();
    expect(rebuilt?.classes).toHaveLength(firstTheme.classes.length - 1);
    expect(rebuilt?.classes.map((c) => c.tier)).toEqual(
      Array.from({ length: firstTheme.classes.length - 1 }, (_, i) =>
        tierForRank(i + 1, firstTheme.classes.length - 1),
      ),
    );
    expect(result.dropped.some((d) => d.label === dropLabel && d.rate === 0.79)).toBe(true);
  });

  it("fails on each floor: theme < 5 classes, main < 70, spooky < 14, wildcard < 1", () => {
    const base = loadTestInputs();

    // 1. Theme under 5 classes
    const tinyTheme = base.themes.find((t) => t.classes.length === 5);
    if (!tinyTheme) throw new Error("expected a 5-class theme");
    const dropOne = tinyTheme.classes[0];
    if (!dropOne) throw new Error("expected class");
    const underMin = buildPromptData(
      { ...base, recognisedRates: { ...base.recognisedRates, [dropOne]: 0.5 } },
      { checkUntil: "2026-02-01" },
    );
    expect(underMin.ok).toBe(false);
    expect(underMin.underMinThemes).toContain(tinyTheme.id);

    // 2. main pool < 70
    const lowMain = buildPromptData(
      {
        ...base,
        themes: [
          ...base.themes.filter((t) => t.pool !== "main"),
          ...base.themes.filter((t) => t.pool === "main").slice(0, MIN_MAIN_THEMES - 1),
        ],
      },
      { checkUntil: "2026-02-01" },
    );
    expect(lowMain.ok).toBe(false);
    expect(lowMain.failures.some((f) => f.includes("main"))).toBe(true);

    // 3. spooky pool < 14
    const lowSpooky = buildPromptData(
      {
        ...base,
        themes: [
          ...base.themes.filter((t) => t.pool !== "spooky"),
          ...base.themes.filter((t) => t.pool === "spooky").slice(0, MIN_SPOOKY_THEMES - 1),
        ],
      },
      { checkUntil: "2026-02-01" },
    );
    expect(lowSpooky.ok).toBe(false);
    expect(lowSpooky.failures.some((f) => f.includes("spooky"))).toBe(true);

    // 4. wildcard pool < 1
    const noWildcard = buildPromptData(
      {
        ...base,
        themes: base.themes.filter((t) => t.pool !== "wildcard"),
      },
      { checkUntil: "2026-02-01" },
    );
    expect(noWildcard.ok).toBe(false);
    expect(noWildcard.failures.some((f) => f.includes("wildcard"))).toBe(true);
    expect(MIN_WILDCARD_THEMES).toBe(1);
  });

  it("checkRotation verifies the committed THEMES through 2040-12-31 within ROTATION_MAX_SALT", () => {
    const check = checkRotation(THEMES, "2040-12-31");
    expect(check.poolSizes).toEqual({ main: 100, spooky: 16, wildcard: 4 });
    expect(check.exceededMaxSalt).toBe(false);
    expect(check.maxSalt).toBeLessThanOrEqual(ROTATION_MAX_SALT);
  });
});
