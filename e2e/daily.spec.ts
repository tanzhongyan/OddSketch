import { expect, type Locator, type Page, test } from "@playwright/test";
import SuperJSON from "superjson";
import { POWER_UP_DEFS, POWER_UP_SEED_PRICES, themeById } from "../packages/shared/contract";
import { PALETTE } from "../src/features/canvas-engine/constants";
import { SHOWN_COLORS } from "../src/features/canvas-engine/shortcuts";
import { scheduleForDate } from "../src/features/daily-dig/rotation";
import { ROUND_MS } from "../src/features/daily-dig/round";
import { utcDate } from "../src/features/daily-dig/schedule";
import { analyzeSettled } from "./helpers/settle";

const FIXTURE_KEY = "oddsketch.daily.fixture";
const TIER_NAMES = ["crumb", "pebble", "nugget", "crystal", "relic", "moonstone"] as const;

/** Stored fixture rounds that each bury the theme's Moonstone, so the run is 70 m a round. */
function moonstoneRounds(count: number, powerUpRound?: number) {
  const date = utcDate(new Date());
  const day = scheduleForDate(date);
  let total = 0;
  const rounds = day.slots.slice(0, count).map((slot, i) => {
    const theme = themeById(slot.themeId);
    const last = theme?.classes.at(-1);
    total += 70;
    return {
      result: {
        date,
        dayNumber: 1,
        round: i + 1,
        valid: true,
        outcome: "confirmed",
        label: last?.label ?? null,
        tier: TIER_NAMES[(last?.tier ?? 6) - 1],
        metres: 70,
        totalMetres: total,
        layer: total >= 400 ? "candy-core" : total >= 310 ? "gold-vein" : "gem-pocket",
        streak: 1,
        points: { depth: 70, streakBonus: 0 },
      },
      drawing: [],
      powerUp: i + 1 === powerUpRound ? "peek" : null,
    };
  });
  return { date, rounds };
}

async function seedFixture(page: Page, stored: unknown) {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key as string, value as string),
    [FIXTURE_KEY, JSON.stringify(stored)],
  );
}

/** The element at the bottom centre of the shaft view is part of the drawn world, not the frame. */
async function expectGroundAtViewBottom(page: Page) {
  const view = page.locator("[data-shaft-view]").first();
  await expect(view).toBeVisible();
  const hit = await view.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const at = document.elementFromPoint(box.left + box.width / 2, box.bottom - 6);
    return at !== el && el.contains(at);
  });
  expect(hit).toBe(true);
}

const SECONDS = ROUND_MS / 1000;
const SIZES = [
  { name: "phone", width: 375, height: 812 },
  { name: "desktop", width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

async function expectNoAxeViolations(page: Page) {
  const results = await analyzeSettled(page);
  expect(results.violations).toEqual([]);
}

/** Draws a square on the round canvas. */
async function drawSquare(page: Page) {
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
}

async function startRound(page: Page) {
  await page.getByRole("button", { name: "Dig", exact: true }).click();
  await expect(page.getByRole("progressbar", { name: "Time left" })).toBeVisible({
    timeout: 60_000,
  });
}

/** True when the whole element sits inside the viewport and above the phone tab bar. */
async function fullyVisible(page: Page, name: RegExp | string) {
  const box = await page.getByRole("button", { name }).boundingBox();
  const nav = await page.getByRole("navigation").last().boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) return false;
  const bottom = nav && nav.y > viewport.height / 2 ? nav.y : viewport.height;
  return box.y >= 0 && box.y + box.height <= bottom;
}

/** Leaves the dig and the chart of what others drew, by skipping the dig and pressing the verb. */
async function finishRound(page: Page, round: number) {
  const next = page.getByRole("button", { name: round >= 7 ? "See your dig" : "Next round" });
  const skip = page.getByRole("button", { name: /^Skip/ });
  await expect(skip.or(next).first()).toBeVisible({ timeout: ROUND_MS + 15_000 });
  if (await skip.isVisible()) await skip.click();
  await expect(next).toBeVisible({ timeout: 15_000 });
  await next.click();
}

test("daily start screen shows round 1 and the credit line", async ({ page }) => {
  await page.goto("/daily");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Daily Dig");
  await expect(page.getByRole("heading", { name: "Round 1 of 7" })).toBeVisible();
  await expect(page.getByText("Quick, Draw! data CC BY 4.0")).toBeVisible();
  await expect(page).toHaveTitle(/Daily Dig #\d+/);
});

test("drawing on the canvas changes the submit button", async ({ page }) => {
  await page.goto("/daily");
  await startRound(page);
  const submit = page.getByRole("button", { name: "Draw something" });
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await drawSquare(page);
  await expect(submit).toHaveCount(0, { timeout: 15_000 });
});

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.emulateMedia({ colorScheme: scheme });
      });

      test("every line names the round length, and a round runs out into the fail beat", async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await page.goto("/", { waitUntil: "networkidle" });
        await expect(page.getByText(`Draw 7 things, ${SECONDS} seconds each.`)).toBeVisible();
        await expectNoAxeViolations(page);

        await page.goto("/daily", { waitUntil: "networkidle" });
        await expect(page.getByText(`Draw the prompt in ${SECONDS} seconds.`)).toBeVisible();
        if (size.width >= 1180) {
          await expect(page.getByText(`Seven rounds, ${SECONDS} s each.`)).toBeVisible();
        }
        await expectNoAxeViolations(page);

        await startRound(page);
        const timer = page.getByRole("progressbar", { name: "Time left" });
        await expect(timer).toHaveAttribute("aria-valuemax", String(SECONDS));
        await expect(timer).toHaveAttribute("aria-valuenow", String(SECONDS));
        await expect(timer).toHaveAttribute("aria-valuenow", String(SECONDS - 2), {
          timeout: 5_000,
        });
        await expect(page.getByText("Nothing dug up").first()).toBeVisible({
          timeout: ROUND_MS + 15_000,
        });
      });

      test("Things that count lists the round's classes and ticks the live guess", async ({
        page,
      }) => {
        test.setTimeout(90_000);
        await page.goto("/daily", { waitUntil: "networkidle" });
        if (size.width < 700) {
          const toggle = page.getByRole("button", { name: /^Things that count \(\d+\)$/ });
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          const items = page.locator(`#${await toggle.getAttribute("aria-controls")} li`);
          await expect(items.first()).toBeVisible();
          const texts = await items.allInnerTexts();
          expect(texts).toEqual([...texts].sort((a, b) => a.localeCompare(b, "en")));
          await expectNoAxeViolations(page);
          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
          await expect(items).toHaveCount(0);
          await toggle.click();
          await expect(items.first()).toBeVisible();
        } else {
          const list = page.getByRole("region", { name: "Things that count" });
          await expect(list).toBeVisible();
          const texts = await list.getByRole("listitem").allInnerTexts();
          expect(texts.length).toBeGreaterThanOrEqual(5);
          expect(texts).toEqual([...texts].sort((a, b) => a.localeCompare(b, "en")));
        }

        await startRound(page);
        if (size.width < 700) {
          expect(await fullyVisible(page, "Draw something")).toBe(true);
          await expect(page.getByRole("progressbar", { name: "Time left" })).toBeInViewport();
          await expect(page.locator("canvas").first()).toBeInViewport({ ratio: 1 });
        }
        await drawSquare(page);
        const bury = page.getByRole("button", { name: /^Bury it/ });
        await expect(bury).toBeVisible({ timeout: 15_000 });
        if (size.width < 700) expect(await fullyVisible(page, /^Bury it/)).toBe(true);

        if (size.width >= 700) {
          const list = page.getByRole("region", { name: "Things that count" });
          const current = list.locator('[aria-current="true"]');
          // The live guess can change between reading the button and the list, so compare them together.
          await expect
            .poll(async () => {
              const text = (await bury.textContent()) ?? "";
              const guess = (text.split(":")[1] ?? "").replace("off prompt", "").trim();
              const ticked = await current.allInnerTexts();
              return text.includes("off prompt") ? ticked.length === 0 : ticked.join() === guess;
            })
            .toBe(true);
        }
        await expectNoAxeViolations(page);
      });

      test("a full run plays the rotation's seven themes and ends on the summary", async ({
        page,
      }) => {
        test.setTimeout(5 * 60_000);
        const day = scheduleForDate(utcDate(new Date()));
        const prompts = day.slots.map((slot) => themeById(slot.themeId)?.prompt ?? "");
        const classSets = day.slots.map(
          (slot) => new Set(themeById(slot.themeId)?.classes.map((c) => c.label)),
        );
        for (const [i, a] of classSets.entries()) {
          for (const b of classSets.slice(i + 1)) {
            expect([...a].filter((label) => b.has(label)).length).toBeLessThanOrEqual(2);
          }
        }

        await page.goto("/daily", { waitUntil: "networkidle" });
        if (size.width >= 1180) {
          const list = page.getByRole("region", { name: "Today's dig" }).getByRole("listitem");
          await expect(list).toContainText(prompts);
        }
        for (let round = 1; round <= 7; round += 1) {
          await expect(page.getByRole("heading", { name: `Round ${round} of 7` })).toBeVisible({
            timeout: 15_000,
          });
          await expect(
            page.getByText(prompts[round - 1] as string, { exact: true }).first(),
          ).toBeVisible();
          await startRound(page);
          if (round === 4 || round === 5) {
            await expect(page.getByText("Nothing dug up").first()).toBeVisible({
              timeout: ROUND_MS + 15_000,
            });
          } else {
            await drawSquare(page);
            await page.getByRole("button", { name: /^Bury it: [^…]/ }).click({ timeout: 15_000 });
          }
          await finishRound(page, round);
        }
        await expect(page.getByText(/^Reached /).first()).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole("button", { name: "Practise, unranked" })).toBeVisible();
        await expectNoAxeViolations(page);
      });

      test("a dig past 400 m runs to the heart rock floor and never shows the frame", async ({
        page,
      }) => {
        test.setTimeout(120_000);
        await seedFixture(page, moonstoneRounds(6));
        await page.goto("/daily", { waitUntil: "networkidle" });
        await expect(page.getByRole("heading", { name: "Round 7 of 7" })).toBeVisible();
        if (size.width >= 700) await expectGroundAtViewBottom(page);
        await startRound(page);
        await drawSquare(page);
        await page.getByRole("button", { name: /^Bury it: [^…]/ }).click({ timeout: 15_000 });
        await expect(page.getByRole("button", { name: "Skip dig" })).toBeVisible({
          timeout: 15_000,
        });
        await expect(page.locator("[data-heart-rock]").first()).toBeAttached();
        await expectGroundAtViewBottom(page);
        await finishRound(page, 7);
        await expect(page.getByText(/^Reached Candy Core/).first()).toBeVisible({
          timeout: 15_000,
        });
        await expectNoAxeViolations(page);
      });

      test("a 490 m summary scrolls down to the heart rock", async ({ page }) => {
        await seedFixture(page, moonstoneRounds(7));
        await page.goto("/daily", { waitUntil: "networkidle" });
        await expect(page.getByText("Reached Candy Core").first()).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole("button", { name: "Practise, unranked" })).toBeVisible();
        const rock = page.locator("[data-heart-rock]").first();
        await rock.evaluate((el) => el.scrollIntoView({ block: "center" }));
        await expect(rock).toBeInViewport();
        await expectNoAxeViolations(page);
      });

      test("an assisted run shows Dug with help and the peek on its round", async ({ page }) => {
        await seedFixture(page, moonstoneRounds(7, 2));
        await page.goto("/daily", { waitUntil: "networkidle" });
        await expect(page.getByText("Reached Candy Core").first()).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText("Dug with help")).toHaveCount(2);
        await expect(page.getByRole("img", { name: "Peek" })).toHaveCount(1);
        await expect(page.getByRole("button", { name: "Practise, unranked" })).toBeVisible();
        await expectNoAxeViolations(page);
      });

      test("a run with no power-up shows no help tag", async ({ page }) => {
        await seedFixture(page, moonstoneRounds(7));
        await page.goto("/daily", { waitUntil: "networkidle" });
        await expect(page.getByText("Reached Candy Core").first()).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText("Dug with help")).toHaveCount(0);
      });
    });
  }
}

/** True when the element sits wholly inside the viewport, above the tab bar, with nothing on top of it. */
async function unobstructed(target: Locator) {
  return target.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const nav = [...document.querySelectorAll("nav")].at(-1)?.getBoundingClientRect();
    const floor =
      nav && nav.height > 0 && nav.top > window.innerHeight / 2 ? nav.top : window.innerHeight;
    const inside =
      box.width > 0 &&
      box.left >= 0 &&
      box.top >= 0 &&
      box.right <= window.innerWidth &&
      box.bottom <= floor;
    // Inset from the edges, clear of the hand-cut rounded corners.
    const xs = [0.2, 0.5, 0.8].map((f) => box.left + box.width * f);
    const ys = [0.25, 0.5, 0.75].map((f) => box.top + box.height * f);
    const points = xs.flatMap((x) => ys.map((y) => [x, y] as const));
    // A disabled control takes no pointer events, so the hit lands on its own container instead.
    const own = (hit: Element | null) => hit !== null && (el.contains(hit) || hit.contains(el));
    return inside && points.every(([x, y]) => own(document.elementFromPoint(x, y)));
  });
}

const PHONES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 430, height: 932 },
] as const;

for (const phone of PHONES) {
  test(`a round at ${phone.width}x${phone.height} fits above the tab bar with the list open`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(phone);
    await page.goto("/daily", { waitUntil: "networkidle" });
    const toggle = page.getByRole("button", { name: /^Things that count \(\d+\)$/ });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await startRound(page);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    const controls = [
      toggle,
      page.getByRole("button", { name: "Draw something" }),
      ...SHOWN_COLORS.map((index) =>
        page.getByRole("button", { name: PALETTE[index]?.name ?? "", exact: true }),
      ),
      ...["Thin", "Thick", "Eraser", "Undo", "Clear"].map((name) =>
        page.getByRole("button", { name, exact: true }),
      ),
    ];
    for (const control of controls) {
      await expect.poll(() => unobstructed(control)).toBe(true);
      const box = await control.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(24);
    }
    const canvas = page.locator("canvas").first();
    await expect(canvas).toBeInViewport({ ratio: 1 });
    expect((await canvas.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(120);
  });
}

test("a tall view at 0 m shows ground down to its bottom", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto("/daily", { waitUntil: "networkidle" });
  await expectGroundAtViewBottom(page);
});

interface PowerUpMockState {
  linked: boolean;
  balance: number;
  usesLeftToday: number;
  usedCalls: Array<{ powerUpId: string; context: unknown }>;
}

async function mockPowerUpTrpc(page: Page, initial: Omit<PowerUpMockState, "usedCalls">) {
  const state: PowerUpMockState = { ...initial, usedCalls: [] };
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
                  id: "11111111-1111-4111-8111-111111111111",
                  handle: "Ada",
                  linked: state.linked,
                  provider: state.linked ? "google" : null,
                  equipped: {},
                  wins: 0,
                  matches: 0,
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
                  balance: state.balance,
                  usesLeftToday: state.usesLeftToday,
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
        state.usedCalls.push({ powerUpId: input.powerUpId, context: input.context });
        const price = POWER_UP_SEED_PRICES[input.powerUpId];
        state.balance = Math.max(0, state.balance - price);
        state.usesLeftToday = Math.max(0, state.usesLeftToday - 1);
        head[String(i)] = [
          [
            {
              result: {
                data: {
                  balance: state.balance,
                  held: 0,
                  paidWith: "points",
                  proof: null,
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
  return state;
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`power-up pause, cancel, redeem peek and disabled states (${size.name} ${scheme})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.emulateMedia({ colorScheme: scheme });

      const mock = await mockPowerUpTrpc(page, {
        linked: true,
        balance: 400,
        usesLeftToday: 3,
      });

      await page.goto("/daily", { waitUntil: "networkidle" });
      await startRound(page);

      const timer = page.locator('[role="progressbar"][aria-label="Time left"]');
      await drawSquare(page);
      await expect(timer).toHaveAttribute("aria-valuenow", String(SECONDS - 2), {
        timeout: 5_000,
      });

      // Open RedeemDialog for Peek: round pauses and timer freezes.
      const powerUpBtn = page.getByRole("button", { name: "Power-ups" });
      await powerUpBtn.click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await expect(
        page.getByRole("heading", { name: "Redeem 150 points for Peek?" }),
      ).toBeVisible();
      await expect(page.getByText("Paused. The clock waits while you pick.")).toBeVisible();
      const pausedAt = Number(await timer.getAttribute("aria-valuenow"));
      await expectNoAxeViolations(page);

      await page.waitForTimeout(2_000);
      expect(Number(await timer.getAttribute("aria-valuenow"))).toBe(pausedAt);

      // Escape cancels with no charge, resumes at the paused second, and returns focus.
      await page.keyboard.press("Escape");
      await expect(page.getByRole("heading", { name: "Redeem 150 points for Peek?" })).toHaveCount(
        0,
      );
      expect(mock.usedCalls).toHaveLength(0);
      await expect(powerUpBtn).toBeFocused();

      // Reopen and Redeem Peek: restarts at 30 s, shows "Redeemed Peek", opens PeekPanel, marks Used.
      await powerUpBtn.click();
      await page.getByRole("menuitem", { name: /Peek/ }).click();
      await page.getByRole("button", { name: "Redeem", exact: true }).click();

      await expect(page.getByText("Redeemed Peek").first()).toBeVisible();
      await expect(timer).toHaveAttribute("aria-valuenow", String(SECONDS), { timeout: 3_000 });
      await expect(page.getByRole("button", { name: "Used", exact: true })).toBeDisabled();
      expect(mock.usedCalls).toEqual([
        {
          powerUpId: "peek",
          context: { mode: "ranked", date: utcDate(new Date()), round: 1 },
        },
      ]);

      const peekRegion = page.getByRole("region", { name: /^Reference peek:/ });
      await expect(peekRegion).toBeVisible();
      await expect(peekRegion.locator("canvas")).toHaveCount(6, { timeout: 10_000 });

      // On phones, PeekPanel must never cover the drawing canvas.
      if (size.width < 700) {
        const panelBox = await peekRegion.boundingBox();
        const canvasBox = await page.locator("canvas").last().boundingBox();
        expect(panelBox && canvasBox).toBeTruthy();
        if (panelBox && canvasBox) {
          expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(canvasBox.y + 2);
        }
      }
      await expectNoAxeViolations(page);
    });
  }
}

test("guest, none-left-today, and practice extra-time power-up states", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  // Guest sees disabled button with link reason.
  await mockPowerUpTrpc(page, { linked: false, balance: 0, usesLeftToday: 3 });
  await page.goto("/daily", { waitUntil: "networkidle" });
  await startRound(page);
  await expect(
    page.getByRole("button", { name: "Link your account to use power-ups" }),
  ).toBeDisabled();

  // Player with 0 uses left today sees "No power-ups left today".
  await page.unroute("**/api/trpc/**");
  await mockPowerUpTrpc(page, { linked: true, balance: 500, usesLeftToday: 0 });
  await page.goto("/daily", { waitUntil: "networkidle" });
  await startRound(page);
  await expect(page.getByRole("button", { name: "No power-ups left today" })).toBeDisabled();

  // Practice round sends practice context and Extra time restarts at 40 s.
  await page.unroute("**/api/trpc/**");
  const practiceMock = await mockPowerUpTrpc(page, {
    linked: true,
    balance: 500,
    usesLeftToday: 3,
  });
  await seedFixture(page, moonstoneRounds(7));
  await page.goto("/daily", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Practise, unranked" }).click();
  await startRound(page);
  await page.getByRole("button", { name: "Power-ups" }).click();
  await page.getByRole("menuitem", { name: /Extra time/ }).click();
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(page.getByText("Redeemed Extra time").first()).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Time left" })).toHaveAttribute(
    "aria-valuemax",
    String(SECONDS + 10),
  );
  expect(practiceMock.usedCalls).toEqual([
    { powerUpId: "extra_time", context: { mode: "practice" } },
  ]);
});

for (const scheme of SCHEMES) {
  for (const size of SIZES) {
    test(`daily ad slots at ${size.name} (${scheme}): placement, no layout shift, blocked fallback and axe`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.route("**/api/analytics", (route) => route.abort());
      await page.goto("/daily", { waitUntil: "networkidle" });

      const sideSlot = page.locator('[data-board-slot="daily-side"]');
      const bottomSlot = page.locator('[data-board-slot="daily-bottom"]');

      await expect(bottomSlot).toBeVisible();
      if (size.width >= 1180) {
        await expect(sideSlot).toBeVisible();
        await expect(sideSlot.getByRole("link", { name: "See supporter gifts" })).toBeVisible();
        await expect(
          bottomSlot.getByText("Open Requests: draw what someone asked for."),
        ).toBeVisible();

        const todayBox = await page.getByRole("region", { name: "Today's dig" }).boundingBox();
        const sideBox = await sideSlot.boundingBox();
        const bottomBox = await bottomSlot.boundingBox();
        expect(todayBox && sideBox && bottomBox).toBeTruthy();
        if (todayBox && sideBox && bottomBox) {
          expect(sideBox.y).toBeGreaterThanOrEqual(todayBox.y + todayBox.height - 2);
          // The Board_Card stacks right under the side billboard in the same column.
          expect(bottomBox.y).toBeGreaterThanOrEqual(sideBox.y + sideBox.height - 2);
          expect(Math.abs(bottomBox.x - sideBox.x)).toBeLessThanOrEqual(1);
        }
      } else {
        await expect(sideSlot).toHaveCount(0);
        await expect(bottomSlot.getByRole("link", { name: "See supporter gifts" })).toBeVisible();
      }

      await expectNoAxeViolations(page);

      // Play into drawing phase; below 1180px daily-bottom sits under the canvas and submit button without shifting them.
      await startRound(page);
      const docTop = (locator: ReturnType<Page["locator"]>) =>
        locator.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return {
            top: rect.top + window.scrollY,
            bottom: rect.bottom + window.scrollY,
            height: rect.height,
          };
        });
      const canvasBefore = await docTop(page.locator("canvas").first());
      const submitBefore = await docTop(
        page.getByRole("button", { name: /Draw something|Bury it/ }),
      );
      if (size.width < 1180) {
        const bottomBefore = await docTop(bottomSlot);
        expect(bottomBefore.top).toBeGreaterThanOrEqual(submitBefore.bottom - 2);
        expect(bottomBefore.top).toBeGreaterThanOrEqual(canvasBefore.bottom - 2);
      }

      // Hiding the House_Card switches to Board_Card with zero document layout shift.
      const activeHouse = size.width >= 1180 ? sideSlot : bottomSlot;
      const slotBefore = await docTop(activeHouse);
      await activeHouse.getByRole("button", { name: "Hide for a week" }).click();
      await expect(
        activeHouse.getByText("Open Requests: draw what someone asked for."),
      ).toBeVisible();

      const canvasAfter = await docTop(page.locator("canvas").first());
      const submitAfter = await docTop(
        page.getByRole("button", { name: /Draw something|Bury it/ }),
      );
      const slotAfter = await docTop(activeHouse);
      expect(Math.abs(canvasAfter.top - canvasBefore.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(submitAfter.top - submitBefore.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(slotAfter.height - slotBefore.height)).toBeLessThanOrEqual(1);

      await expectNoAxeViolations(page);
    });
  }
}
