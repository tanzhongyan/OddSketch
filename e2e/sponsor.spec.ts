import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("guest presses Start on SGD 5 and sees the link prompt with no RedeemDialog", async ({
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

  await page.getByRole("button", { name: /Start SGD 5\b/ }).click();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toBeVisible();
  await expect(page.getByText(/Redeem .* points for/)).toHaveCount(0);
});

test("linked player sees Start disabled until age checkbox is ticked via keyboard, then reaches checkout", async ({
  page,
}) => {
  await page.goto("/sponsor?scenario=ok");
  const startSgd5 = page.getByRole("button", { name: /Start SGD 5\b/ });
  const startSgd15 = page.getByRole("button", { name: /Start SGD 15/ });
  const startSgd50 = page.getByRole("button", { name: /Start SGD 50/ });

  await expect(startSgd5).toBeDisabled();
  await expect(startSgd15).toBeDisabled();
  await expect(startSgd50).toBeDisabled();
  await expect(page.getByText("Tick this box before starting checkout.")).toBeVisible();

  const checkbox = page.getByRole("checkbox", {
    name: "I am 18 or older, or a parent or guardian agrees to this purchase",
  });
  await expect(checkbox).not.toBeChecked();
  await checkbox.focus();
  await page.keyboard.press("Space");
  await expect(checkbox).toBeChecked();

  await expect(startSgd5).toBeEnabled();
  await expect(startSgd15).toBeEnabled();
  await expect(startSgd50).toBeEnabled();

  await startSgd5.click();
  await expect(page).toHaveURL(/\/sponsor\?checkout=done&session_id=fixture-sgd-5/);
  await expect(page.getByText("Thanks. Your gold is already digging.")).toBeVisible();
});

test("the thank-you card needs the server to confirm the session, not the query string", async ({
  page,
}) => {
  await page.goto("/sponsor?scenario=ok&checkout=done");
  await expect(page.getByText("Thanks. Your gold is already digging.")).toHaveCount(0);
  await page.goto("/sponsor?scenario=ok&checkout=done&session_id=fixture-sgd-5");
  await expect(page.getByText("Thanks. Your gold is already digging.")).toBeVisible();
  await page.goto("/sponsor?scenario=error&checkout=done&session_id=fixture-sgd-5");
  await expect(page.getByText(/payment did not go through/)).toBeVisible();
});

test("owned tier displays Owned instead of Start", async ({ page }) => {
  await page.goto("/sponsor?scenario=owned");
  const sgd5Card = page.locator('[data-tier="sgd-5"]');
  await expect(sgd5Card.getByText("Owned", { exact: true })).toBeVisible();
  await expect(sgd5Card.getByRole("button", { name: /Start/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Start SGD 15/ })).toBeVisible();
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
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations).toEqual([]);
      });
    }
  }
}
