import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;

const SCHEMES = ["light", "dark"] as const;

test.describe("admin revenue screen", () => {
  test("staff views monthly revenue with no refund action and sees No data for empty range", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    try {
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const colorScheme of SCHEMES) {
          await page.emulateMedia({ colorScheme });
          await page.goto("/admin/revenue", { waitUntil: "networkidle" });
          await expect(page.getByRole("heading", { name: "Revenue" })).toBeVisible();
          // Requirement 11.8: no refund button anywhere on Revenue
          await expect(page.getByRole("button", { name: /refund/i })).toHaveCount(0);
          const axe = await new AxeBuilder({ page }).analyze();
          expect(axe.violations).toEqual([]);
        }
      }

      // Change range to a past window with no orders -> "No data"
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByLabel("From").fill("2020-01-01");
      await page.getByLabel("To", { exact: true }).fill("2020-01-31");
      await expect(page.getByText("No data")).toBeVisible();
    } finally {
      await session.cleanup();
    }
  });
});
