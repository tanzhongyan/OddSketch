import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import SuperJSON from "superjson";
import {
  POWER_UP_DEFS,
  POWER_UP_SEED_PRICES,
  purchaseProofFixture,
} from "../packages/shared/contract";

const SIZES = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

interface RoomPowerUpMockOptions {
  balance: number;
  usesLeftToday: number;
  proofOverride?: string;
}

async function mockRoomPowerUps(page: Page, opts: RoomPowerUpMockOptions) {
  let balance = opts.balance;
  let usesLeftToday = opts.usesLeftToday;
  const usedCalls: Array<{ powerUpId: string; context: unknown }> = [];

  await page.route("**/api/trpc/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const procs = url.pathname.replace(/^\/api\/trpc\//, "").split(",");
    const rawBody = req.method() === "POST" ? req.postDataJSON() : null;
    const head: Record<string, unknown> = {};

    for (let i = 0; i < procs.length; i++) {
      const proc = procs[i];
      if (proc === "powerups.list") {
        head[String(i)] = [
          [
            {
              result: {
                data: {
                  balance,
                  usesLeftToday,
                  powerUps: (["peek", "hint", "extra_time"] as const).map((id) => ({
                    id,
                    name: POWER_UP_DEFS[id].name,
                    effect: POWER_UP_DEFS[id].effect,
                    modes: [...POWER_UP_DEFS[id].modes],
                    pricePoints: POWER_UP_SEED_PRICES[id],
                    held: 0,
                    freeToday: 0,
                  })),
                },
              },
            },
          ],
        ];
      } else if (proc === "powerups.use") {
        const entry = rawBody?.[String(i)];
        const input = (entry ? SuperJSON.deserialize(entry) : {}) as {
          powerUpId: "peek" | "hint" | "extra_time";
          context: unknown;
        };
        usedCalls.push({ powerUpId: input.powerUpId, context: input.context });
        balance = Math.max(0, balance - POWER_UP_SEED_PRICES[input.powerUpId]);
        usesLeftToday = Math.max(0, usesLeftToday - 1);
        head[String(i)] = [
          [
            {
              result: {
                data: {
                  balance,
                  held: 0,
                  paidWith: "points",
                  proof: opts.proofOverride ?? `mock:${input.powerUpId}`,
                },
              },
            },
          ],
        ];
      } else {
        await route.continue();
        return;
      }
    }

    await route.fulfill({
      status: 200,
      contentType: "application/jsonl",
      body: `${JSON.stringify(SuperJSON.serialize(head))}\n`,
    });
  });

  return { usedCalls };
}

async function createAndStartRoom(
  host: Page,
  watcher: Page | null,
  fuseSeconds: number,
): Promise<string> {
  await host.goto("/rooms", { waitUntil: "networkidle" });
  await host.getByRole("button", { name: "Create a room" }).click();
  await host.getByRole("button", { name: "Private room" }).click();
  await host.getByLabel("Fuse seconds").fill(String(fuseSeconds));
  await host.getByRole("button", { name: "Create room", exact: true }).click();
  await expect(host).toHaveURL(/\/rooms\/[A-Z]{4}$/);
  const code = host.url().split("/").pop() ?? "";
  await expect(host.getByRole("heading", { name: `Room ${code}` })).toBeVisible();

  if (watcher) {
    await watcher.goto(`/rooms/${code}`, { waitUntil: "networkidle" });
    await expect(watcher.getByRole("heading", { name: `Room ${code}` })).toBeVisible();
    await watcher.getByRole("button", { name: "Ready", exact: true }).click();
  }

  await expect(host.getByRole("button", { name: "Start match" })).toBeEnabled({ timeout: 10_000 });
  await host.getByRole("button", { name: "Start match" }).click();
  await expect(host.getByText("Your turn!")).toBeVisible({ timeout: 10_000 });
  return code;
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`holder redeems Peek, balloon stays visible and refills, watcher sees notice (${size.name} ${scheme})`, async ({
      browser,
    }) => {
      test.setTimeout(90_000);
      const hostCtx = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        colorScheme: scheme,
      });
      const watcherCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        colorScheme: scheme,
      });
      const host = await hostCtx.newPage();
      const watcher = await watcherCtx.newPage();

      try {
        const mock = await mockRoomPowerUps(host, { balance: 400, usesLeftToday: 3 });
        await mockRoomPowerUps(watcher, { balance: 400, usesLeftToday: 3 });
        const code = await createAndStartRoom(host, watcher, 25);

        // Watcher sees no power-up button.
        await expect(watcher.getByText(/is drawing\./)).toBeVisible();
        await expect(watcher.getByRole("button", { name: /Power-ups|Used this turn/ })).toHaveCount(
          0,
        );

        const powerUpBtn = host.getByRole("button", { name: "Power-ups" });
        await expect(powerUpBtn).toBeEnabled();
        const balloon = host.locator("[data-fuse-balloon]");
        const initialSeq = Number(await balloon.getAttribute("data-fuse-seq"));

        // Open RedeemDialog for Peek: balloon stays visible outside dialog and keeps inflating.
        await powerUpBtn.click();
        await host.getByRole("menuitem", { name: /Peek/ }).click();
        const dialog = host.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await expect(
          host.getByRole("heading", { name: "Redeem 150 points for Peek?" }),
        ).toBeVisible();

        const balloonBox = await balloon.boundingBox();
        const dialogBox = await dialog.boundingBox();
        expect(balloonBox && dialogBox).toBeTruthy();
        if (balloonBox && dialogBox) {
          const overlaps =
            balloonBox.x < dialogBox.x + dialogBox.width - 2 &&
            balloonBox.x + balloonBox.width - 2 > dialogBox.x &&
            balloonBox.y < dialogBox.y + dialogBox.height - 2 &&
            balloonBox.y + balloonBox.height - 2 > dialogBox.y;
          expect(overlaps, `FuseBalloon overlapped RedeemDialog at ${size.name}`).toBe(false);
        }

        const shareBefore = Number(await balloon.getAttribute("data-fuse-share"));
        await host.waitForTimeout(1_000);
        const shareAfter = Number(await balloon.getAttribute("data-fuse-share"));
        expect(shareAfter).toBeGreaterThan(shareBefore);

        expect((await new AxeBuilder({ page: host }).analyze()).violations).toEqual([]);

        // Escape cancels with no charge and returns focus to Power-ups button.
        await host.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        expect(mock.usedCalls).toHaveLength(0);
        await expect(powerUpBtn).toBeFocused();

        // Reopen and Redeem Peek: sends proof, refills balloon, opens PeekPanel, marks Used this turn.
        await powerUpBtn.click();
        await host.getByRole("menuitem", { name: /Peek/ }).click();
        await host.getByRole("button", { name: "Redeem", exact: true }).click();

        await expect(dialog).toHaveCount(0);
        await expect(host.getByText(/used Peek/)).toBeVisible({ timeout: 5_000 });
        await expect(watcher.getByText(/used Peek/)).toBeVisible({ timeout: 5_000 });
        await expect(watcher.getByRole("region", { name: /^Reference peek:/ })).toHaveCount(0);

        const refilledSeq = Number(await balloon.getAttribute("data-fuse-seq"));
        expect(refilledSeq).toBeGreaterThan(initialSeq);
        const refilledShare = Number(await balloon.getAttribute("data-fuse-share"));
        expect(refilledShare).toBeLessThan(0.35);

        await expect(host.getByRole("button", { name: "Used this turn" })).toBeDisabled();
        const peekRegion = host.getByRole("region", { name: /^Reference peek:/ });
        await expect(peekRegion).toBeVisible();
        await expect(peekRegion.locator("canvas")).toHaveCount(6, { timeout: 10_000 });
        expect(mock.usedCalls[0]).toMatchObject({
          powerUpId: "peek",
          context: { mode: "room", roomCode: code },
        });

        expect((await new AxeBuilder({ page: host }).analyze()).violations).toEqual([]);
      } finally {
        await hostCtx.close();
        await watcherCtx.close();
      }
    });
  }
}

test("shortfall, none-left, guest, rejected proof and burnt-while-open room power-up states", async ({
  browser,
}) => {
  test.setTimeout(90_000);

  // 1. Not enough points: dialog shows "Need 70 more points" and disables Redeem.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await mockRoomPowerUps(page, { balance: 80, usesLeftToday: 3 });
      await createAndStartRoom(page, null, 20);
      await page.getByRole("button", { name: "Power-ups" }).click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await expect(page.getByText("Need 70 more points")).toBeVisible();
      await expect(page.getByRole("button", { name: "Redeem", exact: true })).toBeDisabled();
    } finally {
      await ctx.close();
    }
  }

  // 2. None left today: button disabled with "No power-ups left today".
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await mockRoomPowerUps(page, { balance: 400, usesLeftToday: 0 });
      await createAndStartRoom(page, null, 20);
      await expect(page.getByRole("button", { name: "No power-ups left today" })).toBeDisabled();
    } finally {
      await ctx.close();
    }
  }

  // 3. Guest Holder: button disabled with "Link your account to use power-ups".
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await page.addInitScript(() => {
        const NativeWebSocket = window.WebSocket;
        class GuestWebSocket extends NativeWebSocket {
          constructor(url: string | URL, protocols?: string | string[]) {
            const next = new URL(String(url));
            if (next.pathname.startsWith("/rooms/")) next.searchParams.set("guest", "1");
            super(next.toString(), protocols);
          }
        }
        window.WebSocket = GuestWebSocket as unknown as typeof WebSocket;
      });
      await mockRoomPowerUps(page, { balance: 400, usesLeftToday: 3 });
      await createAndStartRoom(page, null, 20);
      await expect(
        page.getByRole("button", { name: "Link your account to use power-ups" }),
      ).toBeDisabled();
    } finally {
      await ctx.close();
    }
  }

  // 4. Rejected refunded proof (expired) shows refund message.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await mockRoomPowerUps(page, {
        balance: 400,
        usesLeftToday: 3,
        proofOverride: purchaseProofFixture.token,
      });
      await createAndStartRoom(page, null, 20);
      await page.getByRole("button", { name: "Power-ups" }).click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await page.getByRole("button", { name: "Redeem", exact: true }).click();
      await expect(page.getByText("That power-up was not used. You get it back.")).toBeVisible({
        timeout: 5_000,
      });
    } finally {
      await ctx.close();
    }
  }

  // 4b. Rejected non-refunded proof (malformed) shows non-refunded message.
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    try {
      await mockRoomPowerUps(page, {
        balance: 400,
        usesLeftToday: 3,
        proofOverride: "malformed",
      });
      await createAndStartRoom(page, null, 20);
      await page.getByRole("button", { name: "Power-ups" }).click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await page.getByRole("button", { name: "Redeem", exact: true }).click();
      await expect(page.getByText("That power-up could not be used.")).toBeVisible({
        timeout: 5_000,
      });
    } finally {
      await ctx.close();
    }
  }

  // 5. Fuse burns while RedeemDialog is open: closes dialog, calls nothing, shows message.
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await ctx.newPage();
    try {
      const mock = await mockRoomPowerUps(page, { balance: 400, usesLeftToday: 3 });
      await createAndStartRoom(page, null, 8);
      await page.getByRole("button", { name: "Power-ups" }).click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByText("The fuse burnt out first.")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(mock.usedCalls).toHaveLength(0);
    } finally {
      await ctx.close();
    }
  }
});
