import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  isLocalSupabaseAvailable,
  signInAsAdmin,
  signInAsLinkedPlayer,
} from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

test.describe("admin users screen", () => {
  test("staff searches users, views detail, sees self-restriction, and passes axe", async ({
    page,
    browser,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    const playerContext = await browser.newContext();
    const playerPage = await playerContext.newPage();
    const player = await signInAsLinkedPlayer(playerPage);

    try {
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const colorScheme of SCHEMES) {
          await page.emulateMedia({ colorScheme });
          await page.goto("/admin/users", { waitUntil: "networkidle" });
          await expect(page.getByRole("heading", { name: "Users" })).toBeVisible();
          const axe = await new AxeBuilder({ page }).analyze();
          expect(axe.violations).toEqual([]);
        }
      }

      // Opening self disables adjust & ban with explanation
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/admin/users/${session.userId}`, { waitUntil: "networkidle" });
      await expect(page.getByText(/cannot adjust points or ban your own account/i)).toBeVisible();
      await expect(page.getByRole("button", { name: /Ban player/i })).toBeDisabled();

      // Lookup the created player by exact UUID
      await page.goto("/admin/users", { waitUntil: "networkidle" });
      await page.getByLabel(/Handle prefix or user ID/i).fill(player.userId);
      await page.getByRole("button", { name: "Search" }).click();
    } finally {
      await player.cleanup();
      await playerContext.close();
      await session.cleanup();
    }
  });
});
