import { expect, type Page, test } from "@playwright/test";
import { themeById } from "../packages/shared/contract";
import { scheduleForDate } from "../src/features/daily-dig/rotation";
import { ROUND_MS } from "../src/features/daily-dig/round";
import { utcDate } from "../src/features/daily-dig/schedule";
import { isLocalSupabaseAvailable } from "./helpers/admin-session";

// Runs only with LIVE_E2E_URL: a server on the real ports and local Supabase with the seed accounts.
const PLAYER = { email: "player@oddsketch.test", password: "oddsketch-dev" };

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async () => {
  test.skip(!(await isLocalSupabaseAvailable()), "local Supabase is not running");
});

const accountButton = (page: Page) => page.getByRole("button", { name: /^(Account, |Sign in$)/ });

/** The header points pill, as a number, once it has loaded. */
async function headerPoints(page: Page): Promise<number> {
  const pill = page.locator('p[title="Points redeem cosmetics and power-ups"] b');
  await expect(pill).toHaveText(/^[\d,]+$/, { timeout: 30_000 });
  return Number((await pill.innerText()).replaceAll(",", ""));
}

async function logInWithEmail(page: Page) {
  await expect(accountButton(page)).toHaveAccessibleName("Sign in", { timeout: 60_000 });
  await accountButton(page).click();
  await page.getByRole("button", { name: "or use email" }).click();
  await page.getByRole("tab", { name: "Log in" }).click();
  await page.getByLabel("Email").fill(PLAYER.email);
  await page.getByLabel("Password").fill(PLAYER.password);
  await page.locator("form").getByRole("button", { name: "Log in" }).click();
}

async function signOut(page: Page) {
  if ((await accountButton(page).getAttribute("aria-expanded")) !== "true") {
    await accountButton(page).click();
  }
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(accountButton(page)).toHaveAccessibleName("Sign in", { timeout: 30_000 });
}

/**
 * The in-browser classifier rarely names a test square, so the round's submit names the theme's
 * deepest answer. Everything else in the round runs as a player plays it.
 */
async function answerDeepest(page: Page) {
  const themeId = scheduleForDate(utcDate(new Date())).slots[0]?.themeId;
  const label = (themeId ? themeById(themeId) : undefined)?.classes.at(-1)?.label;
  if (!label) throw new Error("no theme for today's first round");
  await page.route("**/api/trpc/daily.submit**", async (route) => {
    const body = route.request().postDataJSON() as Record<
      string,
      { json: Record<string, unknown> }
    >;
    for (const call of Object.values(body)) {
      call.json.label = label;
      call.json.confidence = 0.9;
    }
    await route.continue({ postData: JSON.stringify(body) });
  });
}

async function playOneDailyRound(page: Page) {
  await answerDeepest(page);
  await page.goto("/daily");
  await page.getByRole("button", { name: "Dig", exact: true }).click();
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
  await page.getByRole("button", { name: /Bury it/ }).click({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /^(Skip|Next round)/ }).first()).toBeVisible({
    timeout: ROUND_MS + 30_000,
  });
}

test("a guest who signs in with email switches to the existing player once", async ({ page }) => {
  await page.goto("/profile");

  // Sign in once and read the player's points.
  await logInWithEmail(page);
  const dialog = page.getByRole("dialog", { name: /already has a player/ });
  // A fresh guest may already hold points; the switch dialog then asks first.
  const settled = accountButton(page).and(page.getByRole("button", { name: /^Account, / }));
  await expect(dialog.or(settled).first()).toBeVisible({ timeout: 30_000 });
  if (await dialog.isVisible()) await dialog.getByRole("button", { name: "Switch" }).click();
  await expect(settled).toBeVisible({ timeout: 30_000 });
  const handle = ((await accountButton(page).getAttribute("aria-label")) ?? "").replace(
    "Account, ",
    "",
  );
  // A fresh page load, so the pill shows the player and not the guest it replaced.
  await page.reload();
  await expect(accountButton(page)).toHaveAccessibleName(`Account, ${handle}`, { timeout: 60_000 });
  const before = await headerPoints(page);

  // Sign out and earn points as a new guest.
  await signOut(page);
  await playOneDailyRound(page);
  await page.goto("/profile");
  const guestPoints = await headerPoints(page);
  expect(guestPoints).toBeGreaterThan(0);

  // Sign in again: the shared dialog asks before anything moves.
  await logInWithEmail(page);
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByRole("heading")).toHaveText("That account already has a player");
  await expect(dialog).toContainText(`${handle}, ${before.toLocaleString("en")} pts.`);
  await expect(dialog).toContainText(
    `Switch to it? Your guest progress (${guestPoints.toLocaleString("en")} pts, 1 dig) will be added to it.`,
  );
  const switchButton = dialog.getByRole("button", { name: "Switch" });
  await switchButton.dblclick();

  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText("Your guest points and items came with you.")).toBeVisible();
  await expect(accountButton(page)).toHaveAccessibleName(`Account, ${handle}`);
  await expect.poll(() => headerPoints(page)).toBe(before + guestPoints);

  // A reload stays signed in and adds nothing twice.
  await page.reload();
  await expect(accountButton(page)).toHaveAccessibleName(`Account, ${handle}`, {
    timeout: 60_000,
  });
  expect(await headerPoints(page)).toBe(before + guestPoints);
  await expect(dialog).toHaveCount(0);
});
