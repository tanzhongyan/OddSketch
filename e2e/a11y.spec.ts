import { expect, test } from "@playwright/test";
import { analyzeSettled } from "./helpers/settle";

/** axe at mobile and desktop widths on the landing, the Daily, the room list and a legal page. */
for (const path of ["/", "/privacy", "/daily", "/rooms"]) {
  for (const width of [375, 1280]) {
    test(`a11y ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const results = await analyzeSettled(page);
      expect(results.violations).toEqual([]);
    });
  }
}
