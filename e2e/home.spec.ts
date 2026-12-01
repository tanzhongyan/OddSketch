import { expect, type Page, test } from "@playwright/test";

/** The home scribble layer: crayon on bare paper, never on controls, and touch still scrolls. */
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
