import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

/** The home scribble layer and live home hub: crayon on paper, live rooms, daily status, board, billboard and axe. */
const inkCount = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-scribble-layer]");
    const data = canvas?.getContext("2d")?.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; data && i < data.length; i += 4) if ((data[i] ?? 0) > 0) count++;
    return count;
  });

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 12 });
  await page.mouse.up();
}

test("a drag on the sky leaves crayon pixels", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("[data-scribble-layer]")).toBeAttached();
  await drag(page, [260, 220], [420, 260]);
  await expect.poll(() => inkCount(page)).toBeGreaterThan(20);
});

test("a drag that starts on the Daily button draws nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const daily = page.getByRole("region", { name: "Daily Dig" }).getByRole("link").first();
  const box = await daily.boundingBox();
  if (!box) throw new Error("the Daily button has no box");
  await drag(page, [box.x + 20, box.y + box.height / 2], [box.x + 220, box.y - 80]);
  await page.waitForTimeout(200);
  expect(await inkCount(page)).toBe(0);
});

test("a touch swipe up on the grass scrolls the phone page", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("[data-scribble-layer]")).toBeAttached();
  const cdp = await context.newCDPSession(page);
  const x = 200;
  const y = 530;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - i * 20 }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
  expect(await inkCount(page)).toBe(0);
  await context.close();
});

test("home shows live rooms and adds a newly created public room from another tab", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const home = await context.newPage();
  await home.goto("/");

  // Mock room server streams live lobby cards immediately.
  const village = home.getByRole("region", { name: "Ghost Rooms" });
  const visibleRooms = village.getByRole("list", { name: "Public rooms" });
  await expect(village.getByText(/room.*live/i)).toBeVisible({ timeout: 10_000 });
  await expect(visibleRooms.getByText("Foggy Crypt")).toBeVisible({ timeout: 10_000 });

  // Create a public room in a second tab on /rooms and confirm its house appears on home.
  const creator = await context.newPage();
  await creator.goto("/rooms");
  await creator.getByRole("button", { name: "Create a room" }).click();
  const dialog = creator.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Create room" }).click();
  await creator.waitForURL(/\/rooms\/[A-Z0-9]{4}$/, { timeout: 15_000 });
  const createdCode = creator.url().split("/").at(-1) ?? "";
  expect(createdCode).toMatch(/^[A-Z0-9]{4}$/);

  await expect(visibleRooms.locator(`a[href="/rooms/${createdCode}"]`)).toBeVisible({
    timeout: 10_000,
  });
  await context.close();
});

test("home reflects today's live Daily Dig progress from storage", async ({ page }) => {
  const today = new Date().toISOString().slice(0, 10);
  await page.addInitScript((date) => {
    localStorage.setItem(
      "oddsketch.daily.fixture",
      JSON.stringify({
        date,
        rounds: [
          {
            result: {
              date,
              dayNumber: 1,
              round: 1,
              valid: true,
              outcome: "confirmed",
              label: "cat",
              tier: "nugget",
              metres: 19,
              totalMetres: 19,
              layer: "wormy-soil",
              streak: 1,
              points: { depth: 19, streakBonus: 0 },
            },
            drawing: [],
            powerUp: null,
          },
        ],
      }),
    );
  }, today);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const daily = page.getByRole("region", { name: "Daily Dig" });
  await expect(daily.getByText("Round 2 of 7")).toBeVisible();
  await expect(daily.getByRole("link", { name: "Continue round 2" })).toBeVisible();
  await expect(daily.getByText("19 m")).toBeVisible();
});

test("home shows the open Request on the NoticeBoard and the pinned drawing in home-billboard", async ({
  page,
}) => {
  await page.route("**/api/analytics", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ tracked: true }),
    });
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const draw = page.getByRole("region", { name: "Doodle Requests" });
  await expect(draw.getByText(/Requested by/).first()).toBeVisible({ timeout: 10_000 });
  await expect(draw.getByText(/Everyone who takes part earns/)).toBeVisible();
  await expect(draw.getByRole("link", { name: "Draw it" })).toBeVisible();
  await expect(draw.getByRole("link", { name: "See all Requests" })).toBeVisible();

  const slot = page.locator('[data-board-slot="home-billboard"]');
  await expect(slot).toBeVisible();
  await expect(slot.locator("canvas")).toBeVisible({ timeout: 10_000 });
});

for (const theme of ["light", "dark"] as const) {
  for (const [width, height] of [
    [375, 812],
    [1440, 900],
  ] as const) {
    test(`home has no horizontal scroll and 0 axe violations at ${width}x${height} (${theme})`, async ({
      page,
    }) => {
      await page.addInitScript((t) => localStorage.setItem("oddsketch-theme", t), theme);
      await page.route("**/api/analytics", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ tracked: true }),
        });
      });
      await page.setViewportSize({ width, height });
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(
        page
          .getByRole("region", { name: "Doodle Requests" })
          .getByText(/Requested by/)
          .first(),
      ).toBeVisible({
        timeout: 10_000,
      });

      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits).toBe(true);

      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}
