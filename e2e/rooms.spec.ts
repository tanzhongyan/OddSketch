import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Smoke for Ghost Rooms against `make mock-rooms` (port 8787) with the app started with
 * NEXT_PUBLIC_ROOMS_URL=ws://localhost:8787. No Worker and no model are involved.
 */
test("the room list shows an open room and a full one", async ({ page }) => {
  await page.goto("/rooms");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ghost Rooms");
  await expect(page.getByRole("link", { name: /ABCD/ })).toBeVisible();
  await expect(page.getByText("Full", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Ghost Rooms/);
});

test("an unknown or malformed code shows the gone screen", async ({ page }) => {
  await page.goto("/rooms/ZZZZ");
  await expect(page.getByRole("heading", { name: "Room full or gone" })).toBeVisible();
  await page.goto("/rooms/abc1");
  await expect(page.getByRole("heading", { name: "Room full or gone" })).toBeVisible();
});

test("two players join a room, the host starts, and the watcher sees the match", async ({
  browser,
}) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("/rooms");
  await host.getByRole("button", { name: "Create a room" }).click();
  await host.getByRole("button", { name: "Create room", exact: true }).click();
  await expect(host).toHaveURL(/\/rooms\/[A-Z]{4}$/);
  const code = host.url().split("/").pop() ?? "";
  await expect(host.getByRole("heading", { name: `Room ${code}` })).toBeVisible();

  await guest.goto(`/rooms/${code}`);
  await expect(guest.getByRole("heading", { name: `Room ${code}` })).toBeVisible();
  expect((await new AxeBuilder({ page: guest }).analyze()).violations).toEqual([]);
  await expect(host.getByRole("heading", { name: /Players 3 of 8/ })).toBeVisible();

  await guest.getByRole("button", { name: "Ready", exact: true }).click();
  await expect(host.getByRole("button", { name: "Start match" })).toBeEnabled();
  await host.getByRole("button", { name: "Start match" }).click();

  await expect(host.getByText("Your turn!")).toBeVisible();
  await expect(host.locator("canvas").first()).toBeVisible();
  await expect(guest.getByText(/is drawing\./)).toBeVisible();
  await expect(guest.getByText("Watching")).toHaveCount(0);

  await host.context().close();
  await guest.context().close();
});
