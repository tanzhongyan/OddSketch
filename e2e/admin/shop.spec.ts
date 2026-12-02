import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

test.describe("admin shop items and power-ups", () => {
  test("staff views shop items, sees no sponsor tier field, checks power-ups, and passes axe", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    try {
      for (const path of ["/admin/shop", "/admin/shop/new", "/admin/shop/power-ups"]) {
        for (const viewport of VIEWPORTS) {
          await page.setViewportSize(viewport);
          for (const colorScheme of SCHEMES) {
            await page.emulateMedia({ colorScheme });
            await page.goto(path, { waitUntil: "networkidle" });
            const axe = await new AxeBuilder({ page }).analyze();
            expect(axe.violations).toEqual([]);
          }
        }
      }

      // Requirement 7.11: staff must NOT see the sponsorTier field
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/admin/shop/new", { waitUntil: "networkidle" });
      await expect(page.getByText(/Sponsor tier \(Super admin only\)/i)).toHaveCount(0);
      await expect(page.getByText("Light theme")).toBeVisible();
      await expect(page.getByText("Dark theme")).toBeVisible();
    } finally {
      await session.cleanup();
    }
  });
});
