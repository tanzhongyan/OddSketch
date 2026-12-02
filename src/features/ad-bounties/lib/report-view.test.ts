import { describe, expect, it, vi } from "vitest";
import { reportView } from "./report-view";

describe("reportView", () => {
  it("sends the slot and the drawing id through ads.view and accepts a counted view", async () => {
    const viewAd = vi.fn(async (_input: { slotId: string; adEntryId: string }) => ({
      counted: true,
    }));
    await expect(reportView({ viewAd }, "home-billboard", "ad-1")).resolves.toBe(true);
    expect(viewAd).toHaveBeenCalledWith({ slotId: "home-billboard", adEntryId: "ad-1" });
  });

  it("still accepts a repeat view, because the drawing was on screen", async () => {
    const viewAd = vi.fn(async () => ({ counted: false }));
    await expect(reportView({ viewAd }, "daily-side", "ad-1")).resolves.toBe(true);
  });

  it("is not accepted when the call fails, so the slot falls back", async () => {
    const viewAd = vi.fn(async () => {
      throw new Error("blocked");
    });
    await expect(reportView({ viewAd }, "daily-side", "ad-1")).resolves.toBe(false);
  });
});
