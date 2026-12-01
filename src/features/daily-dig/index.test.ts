import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as dailyDig from "./index";

describe("daily-dig index barrel", () => {
  it("exports every name the frontend imports", () => {
    const expectedNames = [
      "scheduleForDate",
      "validDay",
      "dayLayout",
      "isSubmittableDate",
      "utcDate",
      "nextPromptAt",
      "dayNumber",
      "isValidAnswer",
      "outcomeOf",
      "answerFromGuesses",
      "thingsThatCount",
      "LAYERS",
      "layerOf",
      "roundDepth",
      "totalDepth",
      "MAX_TOTAL_METRES",
      "currentStreak",
      "buildShareText",
      "buildShareCard",
      "TIER_SQUARE",
      "FAIL_SQUARE",
      "roundReducer",
      "initialRound",
      "COUNTDOWN_MS",
      "ROUND_MS",
      "GUESS_INTERVAL_MS",
      "classifySubmitError",
      "retryDelayMs",
      "planRetry",
      "roundClock",
      "savePending",
      "loadPending",
      "removePending",
      "clearPending",
      "PENDING_KEY",
      "submitInputSchema",
      "resultSchema",
      "todaySchema",
      "distributionSchema",
      "summarySchema",
      "historySchema",
      "CREDIT_LINE",
    ] as const;

    for (const name of expectedNames) {
      expect(dailyDig).toHaveProperty(name);
    }
  });

  it("does not export server code", () => {
    expect(dailyDig).not.toHaveProperty("submitDaily");
    expect(dailyDig).not.toHaveProperty("ensurePrompt");
    expect(dailyDig).not.toHaveProperty("themeFailRates");
    expect(dailyDig).not.toHaveProperty("dailyRouter");
  });

  it("contains the UI exports marker and nothing above it imports components", () => {
    const indexPath = path.join(__dirname, "index.ts");
    const content = fs.readFileSync(indexPath, "utf-8");
    const marker = "// UI exports";
    expect(content).toContain(marker);
    const beforeMarker = content.split(marker)[0] ?? "";
    expect(beforeMarker).not.toMatch(/components/);
  });
});
