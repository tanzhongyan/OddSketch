import { expect, test } from "@playwright/test";
import {
  isLocalSupabaseAvailable,
  signInAsAdmin,
  signInAsLinkedPlayer,
} from "./helpers/admin-session";
import { totp } from "./helpers/totp";

test.describe("admin access gate", () => {
  test("TOTP helper matches RFC 6238 SHA-1 test vectors", () => {
    // RFC 6238 Appendix B ASCII secret "12345678901234567890" in base32.
    const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totp(rfcSecret, 59_000, { digits: 8 })).toBe("94287082");
    expect(totp(rfcSecret, 59_000)).toBe("287082");
    expect(totp(rfcSecret, 1_111_111_109_000, { digits: 8 })).toBe("07081804");
    expect(totp(rfcSecret, 1_234_567_890_000, { digits: 8 })).toBe("89005924");
  });

  test("unauthenticated / guest visitor receives 404 and plain not-found page on /admin", async ({
    page,
    request,
  }) => {
    const response = await page.goto("/admin", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(404);
    const headers = response?.headers() ?? {};
    expect(headers["x-robots-tag"]).toContain("noindex");
    expect(headers["cache-control"]).toContain("no-store");

    // Same plain 404 on nested admin paths and session endpoint.
    const nested = await page.goto("/admin/staff", { waitUntil: "domcontentloaded" });
    expect(nested?.status()).toBe(404);

    const sessionRes = await request.post("/api/admin/session");
    expect(sessionRes.status()).toBe(404);

    const whoamiRes = await request.get("/api/trpc/admin.whoami");
    expect(whoamiRes.status()).toBe(404);
  });

  test("robots.txt disallows /admin and sitemap.xml lists no /admin URL", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.ok()).toBe(true);
    const robotsText = await robots.text();
    expect(robotsText).toMatch(/Disallow:\s*\/admin/i);

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    const sitemapXml = await sitemap.text();
    expect(sitemapXml).not.toMatch(/\/admin(?=[<\s/])/i);
  });

  test("linked non-admin still receives 404 on /admin when local Supabase is running", async ({
    page,
    request,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const player = await signInAsLinkedPlayer(page);
    try {
      const response = await page.goto("/admin", { waitUntil: "networkidle" });
      expect(response?.status()).toBe(404);

      const sessionRes = await request.post("/api/admin/session", {
        headers: { Authorization: `Bearer ${player.accessToken}` },
      });
      expect(sessionRes.status()).toBe(404);
    } finally {
      await player.cleanup();
    }
  });

  test("signInAsAdmin helper establishes a staff AAL2 session when local Supabase is running", async ({
    page,
  }) => {
    const available = await isLocalSupabaseAvailable();
    test.skip(!available, "Local Supabase is not running on this host");

    const admin = await signInAsAdmin(page, { role: "staff" });
    try {
      expect(admin.accessToken.length).toBeGreaterThan(0);
      expect(admin.totpSecret.length).toBeGreaterThan(0);
    } finally {
      await admin.cleanup();
    }
  });
});
