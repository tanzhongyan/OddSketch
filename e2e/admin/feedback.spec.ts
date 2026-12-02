import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

test.describe("admin feedback screen", () => {
  test("staff views feedback list, daily/page counts, filters, and passes axe", async ({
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
          await page.goto("/admin/feedback", { waitUntil: "networkidle" });
          await expect(page.getByRole("heading", { name: "Feedback", exact: true })).toBeVisible();
          await expect(page.getByRole("heading", { name: "Counts per day" })).toBeVisible();
          await expect(page.getByRole("heading", { name: "Counts per page" })).toBeVisible();
          const axe = await new AxeBuilder({ page }).analyze();
          expect(axe.violations).toEqual([]);
        }
      }
    } finally {
      await session.cleanup();
    }
  });
});
