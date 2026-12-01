import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { themeById } from "../packages/shared/contract";
import { scheduleForDate } from "../src/features/daily-dig/rotation";
import { ROUND_MS } from "../src/features/daily-dig/round";
import { utcDate } from "../src/features/daily-dig/schedule";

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
  const results = await new AxeBuilder({ page }).analyze();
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
          await expect(toggle).toHaveAttribute("aria-expanded", "false");
          await toggle.click();
          await expect(toggle).toHaveAttribute("aria-expanded", "true");
          const items = page.locator(`#${await toggle.getAttribute("aria-controls")} li`);
          await expect(items.first()).toBeVisible();
          const texts = await items.allInnerTexts();
          expect(texts).toEqual([...texts].sort((a, b) => a.localeCompare(b, "en")));
          await expectNoAxeViolations(page);
          await toggle.click();
          await expect(items).toHaveCount(0);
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
          const text = (await bury.textContent()) ?? "";
          const guess = (text.split(":")[1] ?? "").replace("off prompt", "");
          const counts = !text.includes("off prompt");
          const current = list.locator('[aria-current="true"]');
          if (counts) await expect(current).toHaveText(guess.trim());
          else await expect(current).toHaveCount(0);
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

test("a tall view at 0 m shows ground down to its bottom", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto("/daily", { waitUntil: "networkidle" });
  await expectGroundAtViewBottom(page);
});
