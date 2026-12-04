import { describe, expect, it } from "vitest";
import { sampleRun } from "../run/fixtures";
import { dailySharePayload } from "./share-button";

describe("dailySharePayload", () => {
  const { summary } = sampleRun(["crumb", "pebble", null, "crystal", "nugget", "crumb", "pebble"]);
  const payload = dailySharePayload(summary, { variant: "light" });

  it("shares the one-line result without the OddSketch prefix", () => {
    expect(payload.text).toBe(`Daily Dig #${summary.dayNumber} · 67 m · 🟫⬜⬛🟦🟨🟫⬜`);
  });

  it("links to the Daily page with the depth for its preview, under the daily_result campaign", () => {
    expect(payload.url).toBe("/daily?depth=67");
    expect(payload.utm).toEqual({ campaign: "daily_result" });
    expect(typeof payload.image).toBe("function");
  });

  it("never puts a round's label in the text", () => {
    expect(payload.text).not.toContain("cat");
  });
});
