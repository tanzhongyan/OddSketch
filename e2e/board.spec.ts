import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Smoke for Doodle Requests against the in-memory fixture port: no backend is involved. */
test("the board lists open Requests and pinned drawings", async ({ page }) => {
  await page.goto("/board");
  await expect(page).toHaveTitle(/Draw/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Draw");
  await expect(page.getByRole("heading", { name: "Open Requests" })).toBeVisible();
  await expect(page.getByRole("link", { name: /very large cup of cocoa/ })).toBeVisible();
  await expect(page.getByRole("figure").first()).toBeVisible();
});

test("a live Request opens its page and the draw screen", async ({ page }) => {
  await page.goto("/board");
  await page.getByRole("link", { name: /very large cup of cocoa/ }).click();
  await page.getByRole("link", { name: "Draw it" }).click();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Send it" })).toBeDisabled();
});

test("an unknown Request shows the empty grave", async ({ page }) => {
  await page.goto("/board/not-a-request");
  await expect(page.getByRole("heading", { name: "This grave is empty" })).toBeVisible();
});

test("the vote screen runs a duel", async ({ page }) => {
  await page.goto("/board");
  await page.getByRole("link", { name: /haunted loaf/ }).click();
  await page.getByRole("link", { name: "Vote" }).click();
  await page.getByRole("button", { name: "This one, the left drawing" }).click();
  await expect(page.getByText("1 voted")).toBeVisible();
});

test("the admin queue lists pending drawings", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByRole("button", { name: "Approve" }).first()).toBeVisible();
});

test("Draw copy never uses the sponsor words", async ({ page }) => {
  await page.goto("/board");
  await expect(page.getByRole("heading", { name: "Open Requests" })).toBeVisible();
  const text = ((await page.locator("main").textContent()) ?? "").toLowerCase();
  expect(text).not.toMatch(/\b(ads?|advert|sponsor|brand|bounty)\b/);
});

const request = (n: number) => `/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a000${n}`;

for (const path of ["/board", request(1), `${request(1)}/draw`, `${request(2)}/vote`, "/admin"]) {
  for (const width of [375, 1280]) {
    test(`a11y ${path} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.getByRole("main")).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}
