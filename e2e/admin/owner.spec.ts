import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { isLocalSupabaseAvailable, signInAsAdmin } from "../helpers/admin-session";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

const OWNER_PATHS = ["/admin/staff", "/admin/audit", "/admin/payments", "/admin/flags"] as const;

test.describe("admin owner screens", () => {
  test("staff sees no Owner navigation group and gets plain 404 on every owner route", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const staff = await signInAsAdmin(page, { role: "staff" });
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/admin", { waitUntil: "networkidle" });
      await expect(page.getByRole("link", { name: "Staff" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Audit log" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Payments" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Flags" })).toHaveCount(0);

      for (const path of OWNER_PATHS) {
        const res = await page.goto(path, { waitUntil: "networkidle" });
        expect(res?.status()).toBe(404);
        await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
      }
    } finally {
      await staff.cleanup();
    }
  });

  test("super-admin opens Staff, Audit, Payments, and Flags across viewports and themes with 0 axe violations", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const owner = await signInAsAdmin(page, { role: "super_admin" });
    try {
      for (const path of OWNER_PATHS) {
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

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/admin/staff", { waitUntil: "networkidle" });
      await expect(page.getByText("Set in env").first()).toBeVisible();

      await page.goto("/admin/flags", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { name: "Feature flags" })).toBeVisible();
    } finally {
      await owner.cleanup();
    }
  });
});
