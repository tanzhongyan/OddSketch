import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { moderateAd, REPORT_AUTO_HIDE_THRESHOLD } from "./moderation";

const entry = { strokes: [], playerId: "p1", campaignId: "c1" };

describe("moderation seam", () => {
  it("moderateAd returns pending for every ad", async () => {
    await expect(moderateAd(entry)).resolves.toBe("pending");
  });

  it("the auto-hide threshold is 3", () => {
    expect(REPORT_AUTO_HIDE_THRESHOLD).toBe(3);
  });

  it("moderation.ts imports no network or SDK module", () => {
    const source = readFileSync(path.join(import.meta.dirname, "moderation.ts"), "utf8");
    expect(source).not.toMatch(/\bfetch\(/);
    expect(source).not.toMatch(/from\s+["'](openai|node:http|node:https|http|https)["']/);
  });
});
