import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const balance = (page: import("@playwright/test").Page) => page.getByTestId("balance");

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

test("a guest sees the link prompt on Buy", async ({ page }) => {
  await page.goto("/shop?scenario=guest");
  await page.getByRole("button", { name: "Buy Big Spoon" }).click();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toBeVisible();
});

test("a linked buy lowers the balance", async ({ page }) => {
  await page.goto("/shop");
  await expect(balance(page)).toHaveText("520");
  await page.getByRole("button", { name: "Buy Big Spoon" }).click();
  await expect(page.getByText("You will have")).toContainText("220");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(balance(page)).toHaveText("220");
  await expect(page.getByRole("button", { name: "Equip Big Spoon" })).toBeVisible();
});

test("equip persists after a reload", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("button", { name: "Equip Toast Ghost" }).click();
  await expect(page.getByRole("button", { name: "Equip Blobby" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Equipped Toast Ghost");
  await page.reload();
  await expect(page.getByRole("button", { name: "Equip Blobby" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Equip Toast Ghost" })).toHaveCount(0);
});

test("the closed shop shows the empty page", async ({ page }) => {
  await page.goto("/shop?flag=off");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Shop is closed for now");
});

test("a sold-out answer from the server shows a toast", async ({ page }) => {
  await page.goto("/shop?scenario=sold_out");
  await page.getByRole("button", { name: "Buy Big Spoon" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(
    page.getByRole("region", { name: /Notifications/ }).getByText("Someone got the last one"),
  ).toBeVisible();
});

test("the profile shows history, stats and inventory", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Moody Teapot");
  await expect(page.getByText("Linked · Google")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Daily history" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Clay Cellar" }).first()).toBeVisible();
});

test("a guest profile offers to link", async ({ page }) => {
  await page.goto("/profile?scenario=guest");
  await expect(page.getByRole("heading", { name: "Save your bones" })).toBeVisible();
  await expect(page.getByText("Room wins are not stored for guests.")).toBeVisible();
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
