import { type Browser, expect, type Page, test } from "@playwright/test";

/**
 * Leaving a room against the real Worker and Lobby: run with PREVIEW_URL set to an app that talks
 * to `wrangler dev` or a deployed Worker. The local run on the mock rooms server ignores this spec.
 */
test.describe.configure({ timeout: 180_000 });

/** Room updates reach every client within this budget (RP1). */
const LIVE_MS = 1_000;
const LOAD_MS = 60_000;

async function player(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

async function createRoom(page: Page): Promise<string> {
  await page.goto("/rooms");
  const create = page.getByRole("button", { name: "Create room", exact: true });
  await expect(async () => {
    await page.getByRole("button", { name: "Create a room" }).click();
    await expect(create).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: LOAD_MS });
  await create.click();
  await expect(page).toHaveURL(/\/rooms\/[A-Z]{4}$/, { timeout: LOAD_MS });
  const code = page.url().split("/").pop() ?? "";
  await expect(page.getByRole("heading", { name: `Room ${code}` })).toBeVisible({
    timeout: LOAD_MS,
  });
  return code;
}

async function joinRoom(page: Page, code: string) {
  await page.goto(`/rooms/${code}`);
  await expect(page.getByRole("heading", { name: `Room ${code}` })).toBeVisible({
    timeout: LOAD_MS,
  });
}

async function ready(page: Page) {
  const button = page.getByRole("button", { name: "Ready", exact: true });
  await expect(async () => {
    if ((await button.getAttribute("aria-pressed")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true", { timeout: 1_500 });
  }).toPass({ timeout: 20_000 });
}

const card = (page: Page, code: string) => page.locator(`li[data-room-code="${code}"]`);

test("a player who closes the tab drops the count, and the emptied room leaves the list", async ({
  browser,
}) => {
  const a = await player(browser);
  const b = await player(browser);
  const code = await createRoom(a);
  await joinRoom(b, code);
  await expect(a.getByRole("heading", { name: "Players 2 of 8" })).toBeVisible();

  await b.context().close();
  await expect(a.getByRole("heading", { name: "Players 1 of 8" })).toBeVisible({
    timeout: LIVE_MS,
  });

  const viewer = await player(browser);
  await viewer.goto("/rooms");
  await expect(card(viewer, code)).toBeVisible({ timeout: LOAD_MS });
  await expect(card(viewer, code)).toContainText("1/8 players");

  await a.getByRole("link", { name: "All rooms" }).click();
  await expect(card(viewer, code)).toHaveCount(0, { timeout: LIVE_MS });
  await expect(a).toHaveURL(/\/rooms$/);
  await expect(card(a, code)).toHaveCount(0);

  await a.context().close();
  await viewer.context().close();
});

test("a mid-match leave updates the roster and the list count, and the last leave delists", async ({
  browser,
}) => {
  const a = await player(browser);
  const b = await player(browser);
  const c = await player(browser);
  const code = await createRoom(a);
  await joinRoom(b, code);
  await joinRoom(c, code);
  const viewer = await player(browser);
  await viewer.goto("/rooms");
  await expect(card(viewer, code)).toContainText("3/8 players", { timeout: LOAD_MS });

  await ready(b);
  await ready(c);
  await expect(a.getByRole("button", { name: "Start match" })).toBeEnabled({ timeout: 20_000 });
  await a.getByRole("button", { name: "Start match" }).click();
  await expect(a.getByText("Your turn!")).toBeVisible({ timeout: 20_000 });

  await c.getByRole("link", { name: "Leave room" }).click();
  const roster = a.getByRole("region", { name: "Players" });
  await expect(roster.getByText("out", { exact: true })).toHaveCount(1, { timeout: LIVE_MS });
  await expect(card(viewer, code)).toContainText("2/8 players", { timeout: LIVE_MS });

  await b.getByRole("link", { name: "Leave room" }).click();
  await expect(card(viewer, code)).toContainText("1/8 players", { timeout: LIVE_MS });

  const allRooms = a.getByRole("link", { name: "All rooms" });
  await expect(allRooms).toBeVisible({ timeout: 15_000 });
  await allRooms.click();
  await expect(card(viewer, code)).toHaveCount(0, { timeout: LIVE_MS });

  for (const page of [a, b, c, viewer]) await page.context().close();
});
