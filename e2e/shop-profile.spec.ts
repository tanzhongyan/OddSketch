import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

type Page = import("@playwright/test").Page;

const balance = (page: Page) => page.getByTestId("balance");
const pick = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

test("home shows the hill with links to the three modes", async ({ page }) => {
  await page.goto("/");
  const daily = page.getByRole("region", { name: "Daily Dig" });
  await expect(daily.getByRole("link", { name: /dig|round/i })).toHaveAttribute("href", "/daily");
  const rooms = page.getByRole("region", { name: "Ghost Rooms" });
  await expect(rooms.getByRole("link", { name: "Create room" })).toHaveAttribute("href", "/rooms");
  const requests = page.getByRole("region", { name: "Doodle Requests" });
  await expect(requests.getByRole("link", { name: "Vote on drawings" })).toHaveAttribute(
    "href",
    "/board",
  );
});

test("a guest sees the link prompt on Redeem", async ({ page }) => {
  await page.goto("/shop?scenario=guest");
  await pick(page, "Big Spoon");
  await page.getByRole("button", { name: "Redeem Big Spoon" }).click();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toBeVisible();
});

test("a linked redeem lowers the balance", async ({ page }) => {
  await page.goto("/shop");
  await expect(balance(page)).toHaveText("520");
  await pick(page, "Big Spoon");
  await page.getByRole("button", { name: "Redeem Big Spoon" }).click();
  await expect(page.getByText("Balance after:")).toContainText("220");
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(balance(page)).toHaveText("220");
  await expect(page.getByRole("button", { name: "Equip Big Spoon" })).toBeVisible();
});

test("equip persists after a reload", async ({ page }) => {
  await page.goto("/shop");
  await pick(page, "Characters");
  await pick(page, "Toast Ghost");
  await page.getByRole("button", { name: "Equip Toast Ghost" }).click();
  await expect(page.getByRole("status")).toHaveText("Equipped Toast Ghost");
  await page.reload();
  await pick(page, "Characters");
  await pick(page, "Blobby");
  await expect(page.getByRole("button", { name: "Equip Blobby" })).toBeVisible();
  await pick(page, "Toast Ghost");
  await expect(page.getByRole("button", { name: "Equipped: Toast Ghost" })).toBeDisabled();
});

test("the closed shop shows the empty page", async ({ page }) => {
  await page.goto("/shop?flag=off");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Shop is closed for now");
});

test("a sold-out answer from the server shows a toast", async ({ page }) => {
  await page.goto("/shop?scenario=sold_out");
  await pick(page, "Big Spoon");
  await page.getByRole("button", { name: "Redeem Big Spoon" }).click();
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(
    page.getByRole("region", { name: /Notifications/ }).getByText("Someone got the last one"),
  ).toBeVisible();
});

test("the profile shows the avatar, stats and the last seven digs", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Moody Teapot");
  await expect(page.getByText("Linked to Google · progress is saved")).toBeVisible();
  await expect(page.getByText("Multiplayer wins")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Last 7 digs" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Clay Cellar" }).first()).toBeVisible();
});

test("a guest profile points to sign-in at the top right", async ({ page }) => {
  await page.goto("/profile?scenario=guest");
  await expect(
    page.getByText(
      "You are playing as a guest. Sign in at the top right to keep your points, cosmetics and streak.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toHaveCount(0);
});

for (const path of ["/", "/shop", "/profile", "/profile?scenario=guest"]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`axe ${path} ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(path, { waitUntil: "networkidle" });
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
}
