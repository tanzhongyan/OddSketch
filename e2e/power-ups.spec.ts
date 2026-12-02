import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import SuperJSON from "superjson";
import { POWER_UP_DEFS, POWER_UP_SEED_PRICES } from "../packages/shared/contract";
import { ROUND_MS } from "../src/features/daily-dig/round";

const SECONDS = ROUND_MS / 1000;
const SIZES = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

interface SharedPowerUpAccount {
  linked: boolean;
  balance: number;
  usesLeftToday: number;
  usedCalls: Array<{ powerUpId: string; context: unknown }>;
}

async function attachPowerUpTrpc(page: Page, account: SharedPowerUpAccount) {
  await page.route("**/api/trpc/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const procs = url.pathname.replace(/^\/api\/trpc\//, "").split(",");
    const rawBody = req.method() === "POST" ? req.postDataJSON() : null;
    const head: Record<string, unknown> = {};

    for (let i = 0; i < procs.length; i++) {
      const proc = procs[i];
      if (proc === "profile.me") {
        head[String(i)] = [
          [
            {
              result: {
                data: {
                  id: "22222222-2222-4222-8222-222222222222",
                  handle: "Mo",
                  linked: account.linked,
                  provider: account.linked ? "google" : null,
                  equipped: {},
                  wins: 1,
                  matches: 2,
                },
              },
            },
          ],
        ];
      } else if (proc === "powerups.list") {
        head[String(i)] = [
          [
            {
              result: {
                data: {
                  balance: account.balance,
                  usesLeftToday: account.usesLeftToday,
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
          context: { mode: "ranked" | "practice" | "room" };
        };
        account.usedCalls.push({ powerUpId: input.powerUpId, context: input.context });
        account.balance = Math.max(0, account.balance - POWER_UP_SEED_PRICES[input.powerUpId]);
        account.usesLeftToday = Math.max(0, account.usesLeftToday - 1);
        head[String(i)] = [
          [
            {
              result: {
                data: {
                  balance: account.balance,
                  held: 0,
                  paidWith: "points",
                  proof: input.context.mode === "room" ? `mock:${input.powerUpId}` : null,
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
}

async function startDailyRound(page: Page) {
  await page.getByRole("button", { name: "Dig", exact: true }).click();
  await expect(page.locator('[role="progressbar"][aria-label="Time left"]')).toBeVisible({
    timeout: 60_000,
  });
}

async function startPrivateRoom(page: Page, fuseSeconds: number) {
  await page.goto("/rooms", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Create a room" }).click();
  await page.getByRole("button", { name: "Private room" }).click();
  await page.getByLabel("Fuse seconds").fill(String(fuseSeconds));
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  await expect(page).toHaveURL(/\/rooms\/[A-Z]{4}$/);
  await expect(page.getByRole("button", { name: "Start match" })).toBeEnabled({ timeout: 10_000 });
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(page.getByText("Your turn!")).toBeVisible({ timeout: 10_000 });
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`end-to-end daily peek, room depth hint, 3-use daily limit and axe (${size.name} ${scheme})`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.emulateMedia({ colorScheme: scheme });

      const account: SharedPowerUpAccount = {
        linked: true,
        balance: 600,
        usesLeftToday: 3,
        usedCalls: [],
      };
      await attachPowerUpTrpc(page, account);

      // 1. Daily ranked round: pause & cancel resumes timer, then redeem Peek (use 1 of 3).
      await page.goto("/daily", { waitUntil: "networkidle" });
      await startDailyRound(page);
      const timer = page.locator('[role="progressbar"][aria-label="Time left"]');
      await expect(timer).toHaveAttribute("aria-valuenow", String(SECONDS - 2), {
        timeout: 5_000,
      });

      const dailyBtn = page.getByRole("button", { name: "Power-ups" });
      await dailyBtn.click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      const pausedAt = Number(await timer.getAttribute("aria-valuenow"));
      await page.waitForTimeout(1_500);
      expect(Number(await timer.getAttribute("aria-valuenow"))).toBe(pausedAt);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(dailyBtn).toBeFocused();
      expect(account.usedCalls).toHaveLength(0);

      // Redeem Peek in Daily.
      await dailyBtn.click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await page.getByRole("button", { name: "Redeem", exact: true }).click();
      await expect(page.getByText("Redeemed Peek").first()).toBeVisible();
      await expect(timer).toHaveAttribute("aria-valuenow", String(SECONDS), { timeout: 3_000 });
      await expect(page.getByRole("button", { name: "Used", exact: true })).toBeDisabled();
      const peekRegion = page.getByRole("region", { name: /^Reference peek:/ });
      await expect(peekRegion).toBeVisible();
      await expect(peekRegion.locator("canvas")).toHaveCount(6, { timeout: 10_000 });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      // 2. Room Holder redeems Depth hint (use 2 of 3) and watches fuse reset.
      await startPrivateRoom(page, 25);
      const balloon = page.locator("[data-fuse-balloon]");
      const seqBefore = Number(await balloon.getAttribute("data-fuse-seq"));

      await page.getByRole("button", { name: "Power-ups" }).click();
      await page.getByRole("menuitem", { name: /Depth hint/ }).click();
      await expect(
        page.getByRole("heading", { name: "Redeem 100 points for Depth hint?" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Redeem", exact: true }).click();

      await expect(page.getByText(/used Depth hint/)).toBeVisible({ timeout: 5_000 });
      await expect(page.getByRole("region", { name: "Depth hint" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Used this turn" })).toBeDisabled();
      expect(Number(await balloon.getAttribute("data-fuse-seq"))).toBeGreaterThan(seqBefore);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

      // 3. Room Holder redeems Peek in another room (use 3 of 3) -> daily limit reached.
      await startPrivateRoom(page, 25);
      await page.getByRole("button", { name: "Power-ups" }).click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await page.getByRole("button", { name: "Redeem", exact: true }).click();
      await expect(page.getByText(/used Peek/)).toBeVisible({ timeout: 5_000 });
      expect(account.usesLeftToday).toBe(0);

      // 4. Fourth attempt on the same day shows "No power-ups left today".
      await page.goto("/daily", { waitUntil: "networkidle" });
      await startDailyRound(page);
      await expect(page.getByRole("button", { name: "No power-ups left today" })).toBeDisabled();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }
}

test("guest sees disabled button and fuse pop closes open dialog with no charge", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 375, height: 812 });

  // Guest in Daily sees disabled button.
  const guestAccount: SharedPowerUpAccount = {
    linked: false,
    balance: 0,
    usesLeftToday: 3,
    usedCalls: [],
  };
  await attachPowerUpTrpc(page, guestAccount);
  await page.goto("/daily", { waitUntil: "networkidle" });
  await startDailyRound(page);
  await expect(
    page.getByRole("button", { name: "Link your account to use power-ups" }),
  ).toBeDisabled();

  // Linked Holder lets fuse pop with dialog open: dialog closes and nothing is redeemed.
  await page.unroute("**/api/trpc/**");
  const roomAccount: SharedPowerUpAccount = {
    linked: true,
    balance: 400,
    usesLeftToday: 3,
    usedCalls: [],
  };
  await attachPowerUpTrpc(page, roomAccount);
  await startPrivateRoom(page, 8);
  await page.getByRole("button", { name: "Power-ups" }).click();
  await page.getByRole("menuitem", { name: /Peek/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("The fuse burnt out first.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(roomAccount.usedCalls).toHaveLength(0);
});
