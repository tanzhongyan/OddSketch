import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import type { LobbyCard } from "../packages/shared/contract";
import { PUBLIC_ROOMS_MAX } from "../packages/shared/contract";
import { roomCardState, sortRoomCards } from "../src/features/ghost-rooms/lib/room-list";
import { env } from "../src/shared/config/env";

const MOCK_HTTP = (env.NEXT_PUBLIC_ROOMS_URL ?? "http://localhost:8787")
  .replace(/^ws/, "http")
  .replace(/\/$/, "");

const COUNTS = [0, 1, 6, 7, 12, 20] as const;
const SIZES = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

async function seedLobby(
  request: import("@playwright/test").APIRequestContext,
  body: { count?: number; states?: ("open" | "mid_match" | "full")[]; reset?: boolean },
): Promise<LobbyCard[]> {
  const response = await request.post(`${MOCK_HTTP}/__lobby`, { data: body });
  expect(response.ok()).toBe(true);
  const data = (await response.json()) as { cards: LobbyCard[] };
  return data.cards;
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

async function expectCardsClean(page: Page, expected: LobbyCard[], viewportWidth: number) {
  const items = page.locator("li[data-room-code]");
  await expect(items).toHaveCount(expected.length);

  const codes = await items.evaluateAll((els) =>
    els.map((el) => el.getAttribute("data-room-code") ?? ""),
  );
  expect(codes).toEqual(expected.map((c) => c.code));

  const boxes = await items.evaluateAll((els) =>
    els.map((el) => {
      const rect = el.getBoundingClientRect();
      const nameEl = el.querySelector("[data-room-name]");
      const linkEl = el.querySelector("a");
      return {
        code: el.getAttribute("data-room-code") ?? "",
        state: el.getAttribute("data-room-state") ?? "",
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        nameText: nameEl?.textContent?.trim() ?? "",
        nameClipped: nameEl ? nameEl.scrollWidth > nameEl.clientWidth + 1 : true,
        hasLink: linkEl !== null,
        linkHeight: linkEl ? linkEl.getBoundingClientRect().height : 0,
        linkName: linkEl?.textContent?.replace(/\s+/g, " ").trim() ?? "",
        hasButton: el.querySelector("button") !== null,
      };
    }),
  );

  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    const card = expected[i];
    if (!a || !card) continue;
    expect(a.nameText).toBe(card.name);
    expect(a.nameClipped, `Room name clipped for ${card.name}`).toBe(false);

    const state = roomCardState(card);
    if (state === "full") {
      expect(a.hasLink, `Full card ${card.code} must not be a link`).toBe(false);
      expect(a.hasButton, `Full card ${card.code} must not contain a button`).toBe(false);
    } else {
      expect(a.hasLink, `${state} card ${card.code} must be a link`).toBe(true);
      expect(a.linkHeight).toBeGreaterThanOrEqual(44);
      expect(a.linkName).toContain(card.name);
      expect(a.linkName).toContain(card.code);
      expect(a.linkName).toContain(`${card.playerCount} of ${card.maxPlayers} players`);
      expect(a.linkName).toContain(state === "mid_match" ? "In a match" : "Open");
    }

    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (!b) continue;
      const overlaps =
        a.x < b.x + b.width - 1 &&
        a.x + a.width - 1 > b.x &&
        a.y < b.y + b.height - 1 &&
        a.y + a.height - 1 > b.y;
      expect(overlaps, `Cards ${a.code} and ${b.code} overlap`).toBe(false);
    }
  }

  if (viewportWidth < 700 && boxes.length > 1) {
    const firstX = boxes[0]?.x ?? 0;
    for (let i = 1; i < boxes.length; i++) {
      const prev = boxes[i - 1];
      const curr = boxes[i];
      if (!prev || !curr) continue;
      expect(Math.abs(curr.x - firstX)).toBeLessThanOrEqual(2);
      expect(curr.y).toBeGreaterThanOrEqual(prev.y + prev.height - 1);
    }
  }
}

test.afterAll(async ({ request }) => {
  await seedLobby(request, { reset: true });
});

for (const count of COUNTS) {
  test(`rooms layout for ${count} rooms at 375px and 1440px in light and dark`, async ({
    page,
    request,
  }) => {
    const seeded = await seedLobby(request, {
      count,
      states: ["full", "mid_match", "open"],
    });
    const sorted = sortRoomCards(seeded);

    for (const size of SIZES) {
      for (const scheme of SCHEMES) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto("/rooms", { waitUntil: "networkidle" });

        await expect(
          page.getByText(`${count} of ${PUBLIC_ROOMS_MAX} public rooms in use`),
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);

        if (count === 0) {
          await expect(page.getByText("No public rooms yet")).toBeVisible();
          await expect(
            page.getByText("Create a room and copy the invite link to bring friends in."),
          ).toBeVisible();
        } else {
          await expectCardsClean(page, sorted, size.width);
        }

        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations,
          `axe violations for count=${count} ${size.name} ${scheme}`,
        ).toEqual([]);
      }
    }
  });
}

test("joining an open room, tapping a full room, and joining a mid-match room as spectator", async ({
  page,
  request,
}) => {
  const seeded = await seedLobby(request, {
    count: 6,
    states: ["open", "mid_match", "full"],
  });
  const sorted = sortRoomCards(seeded);
  const openCard = sorted.find((c) => roomCardState(c) === "open");
  const midCard = sorted.find((c) => roomCardState(c) === "mid_match");
  const fullCard = sorted.find((c) => roomCardState(c) === "full");
  if (!openCard || !midCard || !fullCard) throw new Error("expected all three room states");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/rooms", { waitUntil: "networkidle" });

  // Tapping a full room does nothing.
  await page.locator(`li[data-room-code="${fullCard.code}"]`).click();
  await expect(page).toHaveURL(/\/rooms$/);

  // Typing the full room's code shows "Room full or gone".
  await page.getByLabel("Room code").fill(fullCard.code);
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page).toHaveURL(new RegExp(`/rooms/${fullCard.code}$`));
  await expect(page.getByRole("heading", { name: "Room full or gone" })).toBeVisible();

  // Joining an open room lands in the lobby.
  await page.goto("/rooms", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: new RegExp(openCard.code) }).click();
  await expect(page).toHaveURL(new RegExp(`/rooms/${openCard.code}$`));
  await expect(page.getByRole("heading", { name: `Room ${openCard.code}` })).toBeVisible();

  // Joining a mid-match room lands as a Spectator.
  await page.goto("/rooms", { waitUntil: "networkidle" });
  await page.getByRole("link", { name: new RegExp(midCard.code) }).click();
  await expect(page).toHaveURL(new RegExp(`/rooms/${midCard.code}$`));
  await expect(page.getByText("Watching")).toBeVisible();
});

test("lobby socket failure shows error with Try again and reconnects", async ({ page }) => {
  let failLobby = true;
  await page.routeWebSocket(/\/lobby(\?|$)/, (ws) => {
    if (failLobby) {
      ws.close();
      return;
    }
    ws.connectToServer();
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/rooms");
  await expect(page.getByText("The room list did not load")).toBeVisible();
  const axeError = await new AxeBuilder({ page }).analyze();
  expect(axeError.violations).toEqual([]);

  failLobby = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText(/of 20 public rooms in use/)).toBeVisible();
});
