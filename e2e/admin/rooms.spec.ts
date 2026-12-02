import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

test.describe("admin rooms screen", () => {
  test("staff views live rooms, looks up a code, and passes axe", async ({ page }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    try {
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const colorScheme of SCHEMES) {
          await page.emulateMedia({ colorScheme });
          await page.goto("/admin/rooms", { waitUntil: "networkidle" });
          await expect(page.getByRole("heading", { name: "Live rooms" })).toBeVisible();
          const axe = await new AxeBuilder({ page }).analyze();
          expect(axe.violations).toEqual([]);
        }
      }

      // Lookup button enables only when 4 letters are entered
      await page.setViewportSize({ width: 1440, height: 900 });
      const lookupBtn = page.getByRole("button", { name: "Look up" });
      await expect(lookupBtn).toBeDisabled();
      await page.getByLabel(/Room code lookup/i).fill("ABCD");
      await expect(lookupBtn).toBeEnabled();
    } finally {
      await session.cleanup();
    }
  });
});
