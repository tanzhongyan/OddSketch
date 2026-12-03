import { expect, test } from "@playwright/test";
import { analyzeSettled } from "./helpers/settle";

test("guest presses Sponsor on a USD 2 item and sees the link prompt with no RedeemDialog", async ({
  page,
}) => {
  await page.goto("/sponsor?scenario=guest");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Help us keep the graveyard open. Get something shiny.",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Sponsors fund the shovels. Everything here is just for looks."),
  ).toBeVisible();
  await expect(
    page.getByText("Bonus points buy the same things as points you earn."),
  ).toBeVisible();

  await page
    .getByRole("button", { name: /Sponsor USD 2\b/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toBeVisible();
  await expect(page.getByText(/Redeem .* points for/)).toHaveCount(0);
});

test("linked player sees Start disabled until age checkbox is ticked via keyboard, then reaches checkout", async ({
  page,
}) => {
  await page.goto("/sponsor?scenario=ok");
  const startUsd2 = page.getByRole("button", { name: /Sponsor USD 2\b/ }).first();
  const startUsd4 = page.getByRole("button", { name: /Sponsor USD 4\b/ }).first();
  const startUsd10 = page.getByRole("button", { name: /Sponsor USD 10\b/ }).first();

  await expect(startUsd2).toBeDisabled();
  await expect(startUsd4).toBeDisabled();
  await expect(startUsd10).toBeDisabled();
  await expect(page.getByText("Tick this box before starting checkout.")).toBeVisible();

  const checkbox = page.getByRole("checkbox", {
    name: "I am 18 or older, or a parent or guardian agrees to this purchase",
  });
  await expect(checkbox).not.toBeChecked();
  await checkbox.focus();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();

  await expect(startUsd2).toBeEnabled();
  await expect(startUsd4).toBeEnabled();
  await expect(startUsd10).toBeEnabled();

  await startUsd2.click();
  await expect(page).toHaveURL(/\/sponsor\?checkout=done&session_id=fixture-usd-2/);
  await expect(page.getByText("Thanks. Your gold is already digging.")).toBeVisible();
});

test("the thank-you card needs the server to confirm the session, not the query string", async ({
  page,
}) => {
  await page.goto("/sponsor?scenario=ok&checkout=done");
  await expect(page.getByText("Thanks. Your gold is already digging.")).toHaveCount(0);
  await page.goto("/sponsor?scenario=ok&checkout=done&session_id=fixture-usd-2");
  await expect(page.getByText("Thanks. Your gold is already digging.")).toBeVisible();
  await page.goto("/sponsor?scenario=error&checkout=done&session_id=fixture-usd-2");
  await expect(page.getByText(/payment did not go through/)).toBeVisible();
});

test("an owned item shows Owned and no button, other items keep their button", async ({ page }) => {
  await page.goto("/sponsor?scenario=owned");
  const goldStickerCard = page.locator("li", {
    has: page.getByRole("heading", { name: "Gold Sticker Pack" }),
  });
  await expect(goldStickerCard.getByText("Owned", { exact: true })).toBeVisible();
  await expect(goldStickerCard.getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sponsor USD 4: Goldie/ })).toBeVisible();
});

test("each card's button starts checkout with its own item id", async ({ page }) => {
  await page.goto("/sponsor?scenario=ok");
  await page.getByRole("checkbox", { name: /I am 18 or older/ }).check();
  await page.getByRole("button", { name: "Sponsor USD 4: Count Boo" }).click();
  await expect(page).toHaveURL(/[?&]item=count-boo\b/);
});

test("closed flag renders the sponsor closed page with a link home", async ({ page }) => {
  await page.goto("/sponsor?flag=off");
  await expect(
    page.getByRole("heading", { level: 1, name: "Sponsoring is closed for now" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Back home" })).toHaveAttribute("href", "/");
});

for (const path of [
  "/sponsor?scenario=ok",
  "/sponsor?scenario=guest",
  "/sponsor?scenario=owned",
  "/sponsor?flag=off",
]) {
  for (const width of [375, 1440]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`axe ${path} at ${width}px (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
        await page.goto(path, { waitUntil: "networkidle" });
        await page.getByRole("heading", { level: 1 }).first().waitFor();
        const results = await analyzeSettled(page);
        expect(results.violations).toEqual([]);
      });
    }
  }
}
