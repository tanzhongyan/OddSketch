import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

/** The header account menu on the shop fixture scenarios: guest and linked. */
const panel = (page: Page) => page.locator('[data-slot="popover-content"]');

async function withTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((t) => localStorage.setItem("oddsketch-theme", t), theme);
}

test("a guest opens Sign in and sees both providers", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/shop?scenario=guest");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(panel(page).getByRole("heading", { name: "Save your bones" })).toBeFocused();
  await expect(panel(page).getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(panel(page).getByRole("button", { name: "Sign in with Discord" })).toBeVisible();
  await expect(panel(page).getByRole("radiogroup", { name: "Theme" })).toBeVisible();
  await panel(page).getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("a linked player reads the handle, provider and points, and reaches the profile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1180, height: 900 });
  await page.goto("/shop");
  await page.getByRole("button", { name: "Account, Moody Teapot 4821" }).click();
  await expect(panel(page).getByRole("heading", { name: "Moody Teapot 4821" })).toBeVisible();
  await expect(panel(page)).toContainText("Signed in with Google");
  await expect(panel(page)).toContainText("pts");
  await expect(panel(page).getByRole("button", { name: "Sign out" })).toBeVisible();
  await panel(page).getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/profile$/);
});

test("Escape closes the panel and returns focus to the account button", async ({ page }) => {
  await page.goto("/shop");
  const button = page.getByRole("button", { name: /^Account, / });
  await button.click();
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(button).toBeFocused();
});

for (const scenario of ["guest", "ok"]) {
  test(`the header never scrolls sideways from 360 to 1920 px (${scenario})`, async ({ page }) => {
    await page.goto(`/shop?scenario=${scenario}`);
    await expect(page.getByRole("button", { name: /^(Sign in|Account, )/ })).toBeVisible();
    for (let width = 360; width <= 1920; width += 40) {
      await page.setViewportSize({ width, height: 800 });
      const fits = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      );
      expect(fits, `${width} px`).toBe(true);
    }
  });
}

for (const theme of ["light", "dark"] as const) {
  for (const width of [375, 1440]) {
    test(`axe with the account panel open at ${width} px in ${theme}`, async ({ page }) => {
      await withTheme(page, theme);
      await page.setViewportSize({ width, height: width < 700 ? 812 : 900 });
      await page.goto("/shop?scenario=guest");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(panel(page)).toBeVisible();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}

for (const path of ["/", "/terms"]) {
  test(`the feedback dock sends a Bug note from ${path}`, async ({ page }) => {
    const sent: unknown[] = [];
    await page.route("**/api/trpc/feedback.submit**", async (route) => {
      sent.push(route.request().postDataJSON());
      await route.fulfill({
        headers: { "content-type": "application/jsonl" },
        body: '{"json":{"0":[[0],[null,0,0]]}}\n{"json":[0,0,[[{"result":{"data":{"json":{"success":true,"id":1}}}}]]]}\n',
      });
    });
    await page.goto(path);
    const dock = page.getByRole("button", { name: "Send feedback" });
    await dock.click();
    const dialog = page.getByRole("dialog", { name: "Send feedback" });
    await dialog.getByRole("button", { name: "Bug" }).click();
    await dialog.getByLabel("Message").fill("The kite is upside down.");
    await dialog.getByRole("button", { name: "Send" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Thanks for your feedback")).toBeVisible();
    await expect(dock).toBeFocused();
    expect(sent).toEqual([
      { 0: { json: { kind: "bug", body: "The kite is upside down.", page: path } } },
    ]);
  });
}
