import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

type Page = import("@playwright/test").Page;

const balance = (page: Page) => page.getByTestId("balance");
const chip = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("home shows the hill with links to the three modes", async ({ page }) => {
  await page.goto("/");
  const daily = page.getByRole("region", { name: "Daily Dig" });
  await expect(daily.getByRole("link", { name: /dig|round/i })).toHaveAttribute("href", "/daily");
  const rooms = page.getByRole("region", { name: "Ghost Rooms" });
  await expect(rooms.getByRole("link", { name: "Create room" })).toHaveAttribute("href", "/rooms");
  const requests = page.getByRole("region", { name: "Doodle Requests" });
  // "See all Requests" is the one link present in every phase (empty board and the ground row can
  // both show it), so assert every match points to the board. "Vote on drawings" links to a vote page.
  const seeAll = requests.getByRole("link", { name: "See all Requests" });
  await expect(seeAll.first()).toBeVisible();
  expect(await seeAll.evaluateAll((els) => els.map((el) => el.getAttribute("href")))).toEqual(
    Array(await seeAll.count()).fill("/board"),
  );
});

test("shop opens on All, filters to Frames and Limited, and survives reload", async ({ page }) => {
  await page.goto("/shop");
  await expect(chip(page, "All")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Try on Big Spoon" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try on Peek", exact: true })).toBeVisible();

  await chip(page, "Frames").click();
  await expect(page).toHaveURL(/kind=frame/);
  await expect(page.getByRole("button", { name: "Try on Washi Tape" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try on Big Spoon" })).toHaveCount(0);

  await chip(page, "Limited").click();
  await expect(page).toHaveURL(/kind=frame&rarity=limited/);
  await expect(page.getByRole("button", { name: "Try on Gold Star Chart" })).toBeVisible();

  await page.reload();
  await expect(chip(page, "Frames")).toHaveAttribute("aria-pressed", "true");
  await expect(chip(page, "Limited")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Try on Gold Star Chart" })).toBeVisible();
});

test("empty filter shows Clear filters and restores items", async ({ page }) => {
  await page.goto("/shop");
  await chip(page, "Pens").click();
  await chip(page, "Unobtainable").click();
  await expect(page.getByText("Nothing here. Try another filter.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(chip(page, "All")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Try on Big Spoon" })).toBeVisible();
});

test("a guest sees the link prompt on Redeem", async ({ page }) => {
  await page.goto("/shop?scenario=guest");
  await page.getByRole("button", { name: "Redeem for 300 pts: Big Spoon" }).first().click();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toBeVisible();
});

test("a linked redeem on Washi Tape lowers the balance and announces Redeemed", async ({
  page,
}) => {
  await page.goto("/shop");
  await expect(balance(page)).toHaveText("520");
  await page.getByRole("button", { name: "Redeem for 300 pts: Washi Tape" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Redeem 300 points for Washi Tape?" }),
  ).toBeVisible();
  await expect(page.getByTestId("balance-after")).toHaveText("220");
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(balance(page)).toHaveText("220");
  await expect(page.getByRole("status")).toHaveText("Redeemed Washi Tape");
  await expect(page.getByRole("button", { name: "Equip: Washi Tape" }).first()).toBeVisible();
});

test("redeeming a Peek power-up from its card updates held count", async ({ page }) => {
  await page.goto("/shop");
  await expect(balance(page)).toHaveText("520");
  await page.getByRole("button", { name: "Redeem for 150 pts: Peek" }).first().click();
  await expect(page.getByRole("heading", { name: "Redeem 150 points for Peek?" })).toBeVisible();
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(balance(page)).toHaveText("370");
  await expect(page.getByRole("status")).toHaveText("Redeemed Peek");
  await expect(page.getByText("You have 1", { exact: true }).first()).toBeVisible();
});

test("pressing Sponsor on Goldie navigates to /sponsor", async ({ page }) => {
  await page.goto("/shop");
  await page.getByRole("link", { name: "Sponsor SGD 15: Goldie" }).first().click();
  await expect(page).toHaveURL(/\/sponsor$/);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Help us keep the graveyard open. Get something shiny.",
    }),
  ).toBeVisible();
});

test("equip persists after a reload", async ({ page }) => {
  await page.goto("/shop");
  await chip(page, "Characters").click();
  await page.getByRole("button", { name: "Equip: Toast Ghost" }).first().click();
  await expect(page.getByRole("status")).toHaveText("Equipped Toast Ghost");
  await page.reload();
  await expect(page.getByRole("button", { name: "Equip: Blobby" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Try on Toast Ghost" }).click();
  await expect(
    page.getByRole("region", { name: "Preview" }).getByText("Equipped", { exact: true }),
  ).toBeVisible();
});

test("the closed shop shows the empty page", async ({ page }) => {
  await page.goto("/shop?flag=off");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Shop is closed for now");
});

test("a sold-out answer from the server shows a toast", async ({ page }) => {
  await page.goto("/shop?scenario=sold_out");
  await page.getByRole("button", { name: "Redeem for 300 pts: Big Spoon" }).first().click();
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(
    page.getByRole("region", { name: /Notifications/ }).getByText("Someone got the last one"),
  ).toBeVisible();
});

test("the profile shows the avatar, stats, power-ups, assisted history and inventory", async ({
  page,
}) => {
  await page.goto("/profile");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Moody Teapot");
  await expect(page.getByText("Linked to Google · progress is saved")).toBeVisible();
  await expect(page.getByText("Multiplayer wins")).toBeVisible();
  await expect(page.getByText("Room matches")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Last 7 digs" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Clay Cellar" }).first()).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Daily dig history" })
      .getByRole("listitem")
      .filter({ hasText: "18 Nov" })
      .getByText("Assisted", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Power-ups" }).getByText("1 free today"),
  ).toBeVisible();
  const inventory = page.getByRole("region", { name: "Your cosmetics" });
  await expect(inventory.getByText("Refunded", { exact: true })).toBeVisible();
  await expect(inventory.getByText("On hold", { exact: true })).toBeVisible();
});

test("equipping Washi Tape from profile inventory persists after reload and Peek stock shows", async ({
  page,
}) => {
  await page.goto("/shop");
  await page.getByRole("button", { name: "Redeem for 300 pts: Washi Tape" }).first().click();
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Redeemed Washi Tape");

  await page.getByRole("button", { name: "Redeem for 150 pts: Peek" }).first().click();
  await page.getByRole("button", { name: "Redeem", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Redeemed Peek");

  await page.goto("/profile");
  await expect(page.getByRole("region", { name: "Power-ups" }).getByText("1 held")).toBeVisible();

  const inventory = page.getByRole("region", { name: "Your cosmetics" });
  await inventory.getByRole("button", { name: "Equip: Washi Tape" }).click();
  await expect(page.getByRole("status")).toHaveText("Equipped Washi Tape");

  await page.reload();
  await expect(page.getByRole("link", { name: /Frame Washi Tape/ })).toBeVisible();
});

test("empty profile shows Nothing dug yet link to /daily and No power-ups yet", async ({
  page,
}) => {
  await page.goto("/profile?scenario=empty");
  await expect(page.getByText("Nothing dug yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Play Daily Dig" })).toHaveAttribute(
    "href",
    "/daily",
  );
  await expect(page.getByText("No power-ups yet.")).toBeVisible();
});

test("a guest profile points to sign-in at the top right", async ({ page }) => {
  await page.goto("/profile?scenario=guest");
  await expect(
    page.getByText(
      "You are playing as a guest. Sign in at the top right to keep your points, cosmetics and streak.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Room wins are not stored for guests.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Save your bones" })).toHaveCount(0);
});

for (const path of [
  "/",
  "/shop",
  "/profile",
  "/profile?scenario=guest",
  "/profile?scenario=empty",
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
