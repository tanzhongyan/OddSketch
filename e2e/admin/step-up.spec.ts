import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import {
  isLocalSupabaseAvailable,
  signInAsAdmin,
  signInAsLinkedPlayer,
} from "../helpers/admin-session";
import { totp } from "../helpers/totp";

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 900 },
] as const;

const SCHEMES = ["light", "dark"] as const;

test.describe("admin TOTP step-up", () => {
  test("guest visitor sees the plain 404 on /admin with zero step-up hints", async ({ page }) => {
    const response = await page.goto("/admin", { waitUntil: "networkidle" });
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByText(/authenticator|6-digit/i)).toHaveCount(0);
  });

  test("linked non-admin sees the plain 404 with no step-up", async ({ page }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const player = await signInAsLinkedPlayer(page);
    try {
      const response = await page.goto("/admin", { waitUntil: "networkidle" });
      expect(response?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
      await expect(page.getByText(/authenticator|6-digit/i)).toHaveCount(0);
    } finally {
      await player.cleanup();
    }
  });

  test("fresh staff enrols TOTP, lands on the console, leaves, and re-enters without a second code", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const { env } = await import("../../src/shared/config/env");
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
    const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
    const databaseUrl = env.DATABASE_URL;
    if (!anonKey || !serviceRoleKey) {
      test.skip(true, "Supabase keys are not configured");
      return;
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const email = `e2e-stepup-${randomUUID().slice(0, 8)}@oddsketch.local`;
    const password = `Pass-${randomUUID()}!`;
    const created = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "Fresh Staff" },
    });
    if (created.error || !created.data.user) {
      throw created.error ?? new Error("Failed to create fresh staff user");
    }
    const userId = created.data.user.id;
    const sql = postgres(databaseUrl, { max: 1 });

    try {
      const grantor = env.SUPER_ADMIN_USER_IDS[0] ?? userId;
      await sql`
        insert into admin_allowlist (user_id, role, granted_by)
        values (${userId}::uuid, 'staff', ${grantor}::uuid)
        on conflict (user_id) do nothing
      `;

      const signedIn = await userClient.auth.signInWithPassword({ email, password });
      if (signedIn.error || !signedIn.data.session) {
        throw signedIn.error ?? new Error("Failed to sign in fresh staff user");
      }

      const host = new URL(supabaseUrl).hostname;
      const storageKey = `sb-${host.split(".")[0] ?? "localhost"}-auth-token`;
      await page.addInitScript(
        ({ key, serialized }: { key: string; serialized: string }) => {
          // Only when absent: later navigations must keep the AAL2 session the page stored.
          if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, serialized);
        },
        { key: storageKey, serialized: JSON.stringify(signedIn.data.session) },
      );

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        for (const colorScheme of SCHEMES) {
          await page.emulateMedia({ colorScheme });
          await page.goto("/admin", { waitUntil: "networkidle" });
          await expect(page.getByRole("heading", { name: "Set up authenticator" })).toBeVisible();
          const axe = await new AxeBuilder({ page }).analyze();
          expect(axe.violations).toEqual([]);
        }
      }

      const secret = ((await page.getByTestId("totp-secret").textContent()) ?? "").trim();
      expect(secret.length).toBeGreaterThan(8);

      // Wrong code keeps focus and announces error
      const input = page.getByLabel("6-digit code");
      await input.fill("000000");
      await page.getByRole("button", { name: "Confirm and open console" }).click();
      // Next's route announcer is also role=alert, so skip it.
      await expect(page.locator('[role="alert"]:not(#__next-route-announcer__)')).toContainText(
        "That code did not work. Try the newest one.",
      );
      await expect(input).toBeFocused();

      // Valid TOTP opens the console
      await input.fill(totp(secret, Date.now()));
      await page.getByRole("button", { name: "Confirm and open console" }).click();
      await expect(page.getByRole("button", { name: "Leave console" })).toBeVisible();

      // Leave console and re-open `/admin` -> enters without another code (ready state)
      await page.getByRole("button", { name: "Leave console" }).click();
      await expect(page).toHaveURL(/\/$/);

      await page.goto("/admin", { waitUntil: "networkidle" });
      await expect(page.getByRole("button", { name: "Leave console" })).toBeVisible();
    } finally {
      await sql`delete from admin_allowlist where user_id = ${userId}::uuid`.catch(() => {});
      await sql.end().catch(() => {});
      await adminClient.auth.admin.deleteUser(userId).catch(() => {});
    }
  });

  test("existing AAL2 staff enters console directly", async ({ page }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const session = await signInAsAdmin(page, { role: "staff" });
    try {
      await page.goto("/admin", { waitUntil: "networkidle" });
      await expect(page.getByRole("button", { name: "Leave console" })).toBeVisible();
    } finally {
      await session.cleanup();
    }
  });
});
