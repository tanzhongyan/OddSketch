import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("ad-bounties public barrel", () => {
  it("exports the names the frontend contract lists and nothing from server/", async () => {
    const api = await import("./index");

    const expectedValues = [
      "AD_ROUND_MS",
      "MAX_AD_DURATION_MS",
      "MAX_SLOTS",
      "MAX_SKIP_KEYS",
      "pairKey",
      "appendSkipKey",
      "castOutcome",
      "slotSizeForRank",
      "formatPrizes",
    ] as const;

    for (const name of expectedValues) {
      expect(api).toHaveProperty(name);
    }

    // Nothing from server/
    expect(api).not.toHaveProperty("moderateAd");
    expect(api).not.toHaveProperty("REPORT_AUTO_HIDE_THRESHOLD");
    expect(api).not.toHaveProperty("adsRouter");
    expect(api).not.toHaveProperty("votesRouter");
    expect(api).not.toHaveProperty("adminRouter");

    // No zod schemas
    expect(api).not.toHaveProperty("submitAdInput");
    expect(api).not.toHaveProperty("seedCampaignInput");
    expect(api).not.toHaveProperty("castVoteInput");

    const indexPath = path.join(__dirname, "index.ts");
    const content = fs.readFileSync(indexPath, "utf8");

    // Has no from "./server
    expect(content).not.toContain('from "./server');
    expect(content).not.toContain("from './server");

    // Contains UI exports marker
    const marker = "// UI exports";
    expect(content).toContain(marker);

    // Pure exports sit above the UI exports marker, UI exports sit below it
    const [beforeMarker = "", afterMarker = ""] = content.split(marker);
    expect(beforeMarker).toMatch(/from\s+["']\.\/lib\//);
    expect(beforeMarker).toMatch(/from\s+["']\.\/schemas\//);
    expect(beforeMarker).not.toMatch(/from\s+["']\.\/(components|hooks)/);
    expect(afterMarker).toMatch(/from\s+["']\.\/components\//);
    expect(afterMarker).not.toMatch(/from\s+["']\.\/(lib|schemas)\//);
  });
});
