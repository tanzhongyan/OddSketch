import { expect, test } from "@playwright/test";

/** Smoke: the daily run starts, counts down and opens the canvas. The model is the real one. */
test("daily start screen shows round 1 and the credit line", async ({ page }) => {
  await page.goto("/daily");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Daily Dig");
  await expect(page.getByRole("heading", { name: "Round 1 of 7" })).toBeVisible();
  await expect(page.getByText("Quick, Draw! data CC BY 4.0")).toBeVisible();
  await expect(page).toHaveTitle(/Daily Dig #\d+/);
});

test("pressing Dig counts down, then offers an inert submit on a blank canvas", async ({
  page,
}) => {
  await page.goto("/daily");
  await page.getByRole("button", { name: "Dig" }).click();
  await expect(page.getByRole("progressbar", { name: "Time left" })).toBeVisible({
    timeout: 60_000,
  });
  const submit = page.getByRole("button", { name: "Draw something" });
  await expect(submit).toBeVisible();
  await expect(submit).toHaveAttribute("aria-disabled", "true");
});

test("drawing on the canvas changes the submit button", async ({ page }) => {
  await page.goto("/daily");
  await page.getByRole("button", { name: "Dig" }).click();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas has no box");
  const at = (fx: number, fy: number) => [box.x + box.width * fx, box.y + box.height * fy] as const;
  await page.mouse.move(...at(0.3, 0.3));
  await page.mouse.down();
  for (const [fx, fy] of [
    [0.7, 0.3],
    [0.7, 0.7],
    [0.3, 0.7],
    [0.3, 0.3],
  ] as const) {
    await page.mouse.move(...at(fx, fy), { steps: 8 });
  }
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Draw something" })).toHaveCount(0, {
    timeout: 15_000,
  });
});
