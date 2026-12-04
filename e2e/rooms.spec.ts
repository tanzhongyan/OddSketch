import { expect, test } from "@playwright/test";
import { PUBLIC_ROOMS_MAX } from "../packages/shared/contract";
import { env } from "../src/shared/config/env";
import { analyzeSettled } from "./helpers/settle";

const MOCK_HTTP = (env.NEXT_PUBLIC_ROOMS_URL ?? "http://localhost:8788")
  .replace(/^ws/, "http")
  .replace(/\/$/, "");
const CAP_MESSAGE = `All ${PUBLIC_ROOMS_MAX} public rooms are in use. Make a private room and share its code instead.`;

/**
 * Smoke for Ghost Rooms against `make mock-rooms` (port 8788) with the app started with
 * NEXT_PUBLIC_ROOMS_URL=ws://localhost:8788. No Worker and no model are involved.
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
  expect((await analyzeSettled(guest)).violations).toEqual([]);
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

test("a player joins under their profile name and changes it from the lobby", async ({
  browser,
}) => {
  const host = await (
    await browser.newContext({ viewport: { width: 375, height: 812 } })
  ).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("/rooms");
  await host.getByRole("button", { name: "Create a room" }).click();
  await host.getByRole("button", { name: "Create room", exact: true }).click();
  await expect(host).toHaveURL(/\/rooms\/[A-Z]{4}$/);
  const code = host.url().split("/").pop() ?? "";
  const players = host.getByRole("region", { name: "Players" });
  /** The seat tagged You: the fixture gives every browser the same profile name. */
  const ownSeat = (page: typeof host) =>
    page
      .getByRole("region", { name: "Players" })
      .getByRole("listitem")
      .filter({ has: page.getByText("You", { exact: true }) });
  await expect(ownSeat(host).getByText("Moody Teapot 4821", { exact: true })).toBeVisible();
  await guest.goto(`/rooms/${code}`);
  await expect(host.getByRole("heading", { name: /Players 3 of 8/ })).toBeVisible();
  // Two seats never show the same name: the second Moody Teapot gets a number.
  await expect(ownSeat(guest).getByText("Moody Teapot 4821 2", { exact: true })).toBeVisible();

  const change = players.getByRole("button", { name: "Change name" });
  await change.click();
  const field = players.getByLabel("New name");
  await expect(field).toBeFocused();
  await field.fill("ab");
  await field.press("Enter");
  await expect(players.getByRole("alert")).toHaveText("Use 3 to 20 characters.");
  expect((await analyzeSettled(host)).violations).toEqual([]);

  await field.fill("Big Spoon");
  await field.press("Enter");
  await expect(change).toBeFocused();
  await expect(players.getByText("Big Spoon", { exact: true })).toBeVisible();
  const guestPlayers = guest.getByRole("region", { name: "Players" });
  await expect(guestPlayers.getByText("Big Spoon", { exact: true })).toBeVisible();

  // The guest cannot take the host's new name.
  await guestPlayers.getByRole("button", { name: "Change name" }).click();
  const guestField = guestPlayers.getByLabel("New name");
  await guestField.fill("big spoon");
  await guestField.press("Enter");
  await expect(guestPlayers.getByRole("alert")).toHaveText(
    "Someone in this room already has that name.",
  );

  await host.reload();
  await expect(ownSeat(host).getByText("Big Spoon", { exact: true })).toBeVisible();

  await host.context().close();
  await guest.context().close();
});

for (const size of [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1440, height: 900 },
] as const) {
  for (const scheme of ["light", "dark"] as const) {
    test(`public cap offers Make it private and Cancel, and blocks lobby switch (${size.name} ${scheme})`, async ({
      page,
      request,
    }) => {
      const seedRes = await request.post(`${MOCK_HTTP}/__lobby`, {
        data: { count: PUBLIC_ROOMS_MAX, states: ["open"] },
      });
      expect(seedRes.ok()).toBe(true);

      try {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto("/rooms", { waitUntil: "networkidle" });
        await expect(
          page.getByText(`${PUBLIC_ROOMS_MAX} of ${PUBLIC_ROOMS_MAX} public rooms in use`),
        ).toBeVisible();

        await page.getByRole("button", { name: "Create a room" }).click();
        const fuseInput = page.getByLabel("Fuse seconds");
        await fuseInput.fill("20");
        await page.getByRole("button", { name: "Create room", exact: true }).click();

        await expect(page.getByText(CAP_MESSAGE)).toBeVisible();
        await expect(page.getByRole("button", { name: "Make it private" })).toBeVisible();
        await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
        expect((await analyzeSettled(page)).violations).toEqual([]);

        // Cancel keeps the dialog open with entered settings preserved.
        await page.getByRole("button", { name: "Cancel" }).click();
        await expect(page.getByText(CAP_MESSAGE)).toHaveCount(0);
        await expect(fuseInput).toHaveValue("20");

        // Retrying and clicking "Make it private" creates a private room with the same settings.
        await page.getByRole("button", { name: "Create room", exact: true }).click();
        await expect(page.getByText(CAP_MESSAGE)).toBeVisible();
        await page.getByRole("button", { name: "Make it private" }).click();

        await expect(page).toHaveURL(/\/rooms\/[A-Z]{4}$/);
        const code = page.url().split("/").pop() ?? "";
        await expect(page.getByRole("heading", { name: `Room ${code}` })).toBeVisible();
        await expect(page.getByText("Private", { exact: true })).toBeVisible();
        await expect(page.getByLabel("Fuse seconds")).toHaveValue("20");

        // Trying to switch to public at the cap shows the message next to visibility and keeps Private.
        await page.getByRole("button", { name: "Public room" }).click();
        await expect(page.getByText(CAP_MESSAGE)).toBeVisible();
        await expect(page.getByRole("button", { name: "Private room" })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
        expect((await analyzeSettled(page)).violations).toEqual([]);
      } finally {
        await request.post(`${MOCK_HTTP}/__lobby`, { data: { reset: true } });
      }
    });
  }
}
