import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;

const SCHEMES = ["light", "dark"] as const;

test.describe("admin console shell and overview", () => {
  test("staff opens Overview, changes range, reads definition tooltip, opens mobile menu, and leaves console", async ({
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
          await page.goto("/admin", { waitUntil: "networkidle" });
          await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
          await expect(page.getByText("Staff")).toBeVisible();
          const robotsMeta = page.locator('meta[name="robots"]');
          await expect(robotsMeta).toHaveAttribute("content", /noindex/i);
          const axe = await new AxeBuilder({ page }).analyze();
          expect(axe.violations).toEqual([]);
        }
      }

      // Desktop interaction: range preset + definition tooltip + top labels round
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto("/admin", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Last 7d" }).click();

      const defButton = page.getByRole("button", { name: "Definition of Daily diggers" }).first();
      await defButton.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByText(/Distinct players with a stored ranked Daily round/i),
      ).toBeVisible();
      await page.keyboard.press("Escape");

      // Mobile interaction: open and close menu by keyboard
      await page.setViewportSize({ width: 375, height: 812 });
      const menuBtn = page.getByRole("button", { name: "Menu" });
      await menuBtn.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog", { name: "Admin Console" })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Admin Console" })).toHaveCount(0);

      // Leave console -> lands on /
      await page.getByRole("button", { name: "Leave console" }).click();
      await expect(page).toHaveURL(/\/$/);
    } finally {
      await session.cleanup();
    }
  });
});
