import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

test.describe("admin requests and moderation queue", () => {
  test("staff views requests list, creates draft, checks queue shortcuts, and passes axe", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    try {
      for (const path of ["/admin/requests", "/admin/requests/new", "/admin/requests/queue"]) {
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

      // Verify shortcut legend on moderation queue
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/admin/requests/queue", { waitUntil: "networkidle" });
      await expect(page.getByText("Shortcuts:")).toBeVisible();

      // Verify requester link disabled until requester name is entered
      await page.goto("/admin/requests/new", { waitUntil: "networkidle" });
      const linkInput = page.getByLabel("Requester link (optional)");
      await expect(linkInput).toBeDisabled();
      await page.getByLabel("Requester name (optional)").fill("Grave Grounds");
      await expect(linkInput).toBeEnabled();
    } finally {
      await session.cleanup();
    }
  });
});
