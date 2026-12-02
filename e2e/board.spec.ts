import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Smoke for Doodle Requests against the in-memory fixture port: no backend is involved. */
test("the board leads with open Requests, prize lists, and the cork pinned wall", async ({
  page,
}) => {
  await page.goto("/board");
  await expect(page).toHaveTitle(/Draw/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Doodle Requests");
  await expect(page.getByRole("heading", { name: "Open Requests" })).toBeVisible();
  await expect(page.getByRole("link", { name: /very large cup of cocoa/ })).toBeVisible();
  await expect(page.getByText("50 points for every approved drawing").first()).toBeVisible();
  await expect(page.getByText("1st: Espresso Auger + 300 points")).toBeVisible();
  await expect(page.getByRole("img", { name: /smiling crayon ghost/i })).toBeVisible();
  await expect(page.locator("[data-reference-picture='empty']")).toBeVisible();
  await expect(page.locator("[data-cork-board]")).toBeVisible();
  await expect(page.locator("[data-place-ribbon='1']")).toContainText("1st place");
  await expect(page.getByRole("figure").first()).toBeVisible();
});

test("picking an open Request via Draw it lands on its page, and Tab focuses a pinned drawing", async ({
  page,
}) => {
  await page.goto("/board");
  await page.getByRole("link", { name: "Draw it" }).first().click();
  await expect(page).toHaveURL(/\/board\/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001$/);
  await page.goBack();
  await expect(page.locator("[data-cork-board]")).toBeVisible();
  const firstReplay = page
    .locator("[data-cork-board]")
    .getByRole("button", { name: "Replay" })
    .first();
  await firstReplay.focus();
  await expect(firstReplay).toBeFocused();
});

test("a live Request opens its page, shows its picture and voting notice, and lets you draw and submit", async ({
  page,
}) => {
  await page.goto("/board");
  await page.getByRole("link", { name: /very large cup of cocoa/ }).click();
  await expect(page).toHaveURL(/\/board\/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001$/);
  await expect(page.getByText(/Voting opens when drawing closes/)).toBeVisible();
  await expect(page.locator("[data-reference-picture='image']")).toBeVisible();
  await page.getByRole("link", { name: "Draw it" }).click();
  await expect(page.locator("[data-reference-picture='image']").first()).toBeVisible();
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Send it" })).toBeDisabled();

  const canvas = page.locator("canvas.cursor-crosshair");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Canvas has no box");
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(box.x + box.width * (0.2 + i * 0.15), box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * (0.35 + i * 0.15), box.y + box.height * 0.7, {
      steps: 5,
    });
    await page.mouse.up();
  }
  await page.getByRole("button", { name: "Send it" }).click();
  await expect(page.getByRole("heading", { name: "Submitted" })).toBeVisible();
});

test("phone draw screen collapses the picture to a thumbnail with Show picture after Start", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001/draw");
  await page.getByRole("button", { name: "Start" }).click();
  const toggle = page.getByRole("button", { name: "Show picture" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(page.getByRole("button", { name: "Hide picture" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.locator("#draw-reference-expanded")).toBeVisible();
  await expect(page.locator("#draw-reference-expanded")).toContainText(
    "Draw a ghost enjoying a very large cup of cocoa.",
  );
  await page.getByRole("button", { name: "Hide picture" }).click();
  await expect(page.locator("#draw-reference-expanded")).toHaveCount(0);
});

test("a picture-less Request keeps the same 4:3 frame dimensions", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001");
  const withPic = await page.locator("[data-reference-picture='image']").boundingBox();
  await page.goto("/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0004");
  const withoutPic = await page.locator("[data-reference-picture='empty']").boundingBox();
  expect(withPic).not.toBeNull();
  expect(withoutPic).not.toBeNull();
  expect(Math.abs((withPic?.width ?? 0) - (withoutPic?.width ?? 0))).toBeLessThanOrEqual(2);
  expect(Math.abs((withPic?.height ?? 0) - (withoutPic?.height ?? 0))).toBeLessThanOrEqual(2);
});

test("an unknown Request shows the empty grave", async ({ page }) => {
  await page.goto("/board/not-a-request");
  await expect(page.getByRole("heading", { name: "This grave is empty" })).toBeVisible();
});

test("the vote screen shows How voting works on first visit, judges 10 duels with a skip, and collapses on reload", async ({
  page,
}) => {
  await page.goto("/board");
  await page.getByRole("link", { name: /haunted loaf/ }).click();
  await expect(page).toHaveURL(/\/board\/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002$/);
  await page.getByRole("link", { name: "Vote" }).click();

  const noteToggle = page.getByRole("button", { name: "How voting works" });
  await expect(noteToggle).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByText("Every drawing gets 10 duels before any drawing gets more."),
  ).toBeVisible();
  await expect(
    page.getByText("Each counted vote earns 2 points when the Request closes, up to 40 a day."),
  ).toBeVisible();

  // Blind duel check: no artist names shown in main
  const voteText = (await page.locator("main").textContent()) ?? "";
  expect(voteText).not.toMatch(/Mossy Ghost|Sleepy Pumpkin|Tiny Bat/);

  // 1 skip + 10 mixed left/right votes
  await page.getByRole("button", { name: "Skip this pair" }).click();
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? "left" : "right";
    await page.getByRole("button", { name: `This one, the ${side} drawing` }).click();
    await expect(page.getByText(`${i + 1} judged`)).toBeVisible();
  }

  // SPA return navigation: "How voting works" starts collapsed on revisit
  await page.getByRole("link", { name: "Back", exact: true }).click();
  await expect(page).toHaveURL(/\/board\/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0002$/);
  await page.getByRole("link", { name: "Vote" }).click();
  await expect(page.getByRole("button", { name: "How voting works" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  // Reload: "How voting works" also starts collapsed after a full reload
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "How voting works" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

test("opening vote on a live Request says Voting is not open yet", async ({ page }) => {
  await page.goto("/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a0001/vote");
  await expect(page.getByRole("heading", { name: "Voting is not open yet" })).toBeVisible();
});

test("the admin area is a plain 404 until the staff gate exists", async ({ page }) => {
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(404);
});

test("Draw copy never uses the sponsor words", async ({ page }) => {
  await page.goto("/board");
  await expect(page.getByRole("heading", { name: "Open Requests" })).toBeVisible();
  const text = ((await page.locator("main").textContent()) ?? "").toLowerCase();
  expect(text).not.toMatch(/\b(ads?|advert|sponsor|brand|bounty)\b/);
});

test("the home notice board renders on CorkBoard and links to /board", async ({ page }) => {
  await page.goto("/");
  const drawZone = page.getByRole("region", { name: "Doodle Requests" });
  await expect(drawZone.locator("[data-cork-board]")).toBeVisible();
  await expect(drawZone.getByRole("link", { name: "Draw it" })).toHaveAttribute(
    "href",
    /\/board\/[^/]+\/draw$/,
  );
  await drawZone.getByRole("link", { name: "See all Requests" }).click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Doodle Requests");
});

const request = (n: number) => `/board/0b6f1c1e-3c7e-4f0a-9d53-1a1a1a1a000${n}`;

for (const path of ["/", "/board", request(1), `${request(1)}/draw`, `${request(2)}/vote`]) {
  for (const width of [375, 1440]) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`a11y ${path} at ${width}px (${colorScheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
        await page.goto(path, { waitUntil: "networkidle" });
        await expect(page.getByRole("main")).toBeVisible();
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
}
