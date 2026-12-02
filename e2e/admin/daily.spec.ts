import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

test.describe("admin daily schedule and themes", () => {
  test("staff inspects daily schedule, opens themes, expands classes, and passes axe", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    try {
      for (const path of ["/admin/daily", "/admin/daily/themes"]) {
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

      // Themes expand check
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/admin/daily/themes", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: /Themes/i })).toBeVisible();
      const firstExpand = page.getByRole("main").getByRole("button", { expanded: false }).first();
      await firstExpand.click();
      await expect(page.getByRole("button", { name: "Close details" })).toBeVisible();
    } finally {
      await session.cleanup();
    }
  });
});
