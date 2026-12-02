#!/usr/bin/env node
/**
 * Dev-only visual capture. Screenshots the approved prototype (docs/design/prototypes/dir-2.html)
 * and the built routes at 375x812 and 1440x900 in light and dark.
 *
 *   node scripts/visual-capture.mjs [proto|built|all] [outDir]
 *
 * Needs `next dev` on :3000 and `make mock-rooms` on :8788 for the built half.
 * Output defaults to .agents/tasks/task-fe-prototype-parity/shots/{proto,before}; set SHOTS_BUILT=after
 * to write the built half to shots/after, SHOTS_ONLY=daily to capture only matching states, and
 * SHOTS_MOTION=1 to keep animations on in the built half.
 */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const which = process.argv[2] ?? "all";
const root = resolve(import.meta.dirname, "..");
const shotsDir = process.argv[3] ?? resolve(root, ".agents/tasks/task-fe-prototype-parity/shots");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const builtDir = process.env.SHOTS_BUILT ?? "before";
/** Only states whose label contains this text, e.g. SHOTS_ONLY=daily. */
const only = process.env.SHOTS_ONLY ?? "";
const sizes = [
  { w: 375, h: 812 },
  { w: 1440, h: 900 },
];
const themes = ["light", "dark"];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];

async function shot(page, dir, name, size, theme) {
  const out = resolve(shotsDir, dir);
  mkdirSync(out, { recursive: true });
  await page.screenshot({ path: resolve(out, `${name}-${size.w}-${theme}.png`) });
}

async function scribble(page, selector = "canvas") {
  const canvas = page.locator(selector).first();
  await canvas.waitFor({ state: "visible", timeout: 60_000 });
  const box = await canvas.boundingBox();
  if (!box) return;
  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
  await page.mouse.move(...at(0.3, 0.3));
  await page.mouse.down();
  for (const [fx, fy] of [
    [0.7, 0.3],
    [0.7, 0.7],
    [0.3, 0.7],
    [0.3, 0.3],
  ]) {
    await page.mouse.move(...at(fx, fy), { steps: 8 });
  }
  await page.mouse.up();
}

/** Run one state; a failure is recorded and does not stop the run. */
async function state(label, fn) {
  if (only && !label.includes(only)) return;
  try {
    await fn();
  } catch (e) {
    failures.push(`${label}: ${String(e.message).split("\n")[0]}`);
  }
}

async function captureProto(browser) {
  const url = pathToFileURL(resolve(root, "docs/design/prototypes/dir-2.html")).href;
  // [name, hash, demo chip label or null]
  const screens = [
    ["home", "home", null],
    ["daily-draw", "daily", "Draw (round 3)"],
    ["daily-dig", "daily", "Dig"],
    ["daily-summary", "daily", "End of day"],
    ["daily-offtheme", "daily", "Off-theme guess"],
    ["draw-requests", "draw", "Requests"],
    ["draw-draw", "draw", "Draw a request"],
    ["draw-vote", "draw", "Vote"],
    ["draw-board", "draw", "Billboard"],
    ["multi-holder", "multiplayer", "Your turn (holder)"],
    ["multi-spectator", "multiplayer", "Spectator view"],
    ["multi-winner", "multiplayer", "Winner"],
    ["shop-tools", "shop", "Tools"],
    ["shop-sponsor", "shop", "Sponsor gifts"],
    ["profile-guest", "profile", "Guest view"],
    ["profile-linked", "profile", "Linked account (wins shown)"],
  ];
  for (const size of sizes) {
    for (const theme of themes) {
      const ctx = await browser.newContext({
        viewport: { width: size.w, height: size.h },
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      await ctx.addInitScript((t) => localStorage.setItem("os-theme", t), theme);
      const page = await ctx.newPage();
      await page.goto(url);
      for (const [name, hash, chip] of screens) {
        await state(`proto ${name} ${size.w} ${theme}`, async () => {
          await page.evaluate((h) => {
            location.hash = h;
          }, hash);
          await wait(500);
          if (chip) {
            await page.locator("#demoBtn").click();
            await page.locator("#demoPanel .chip", { hasText: chip }).first().click();
            await wait(900);
          }
          await shot(page, "proto", name, size, theme);
        });
      }
      await ctx.close();
    }
  }
}

async function captureBuilt(browser) {
  for (const size of sizes) {
    for (const theme of themes) {
      const ctx = await browser.newContext({
        viewport: { width: size.w, height: size.h },
        colorScheme: theme,
        reducedMotion: process.env.SHOTS_MOTION === "1" ? "no-preference" : "reduce",
        baseURL: base,
      });
      await ctx.addInitScript((t) => localStorage.setItem("oddsketch-theme", t), theme);
      const page = await ctx.newPage();
      const go = async (name, path, extra) => {
        await state(`built ${name} ${size.w} ${theme}`, async () => {
          await page.goto(path, { waitUntil: "domcontentloaded" });
          await wait(1500);
          if (extra) await extra();
          await shot(page, builtDir, name, size, theme);
        });
      };
      await go("home", "/");
      await go("daily-start", "/daily");
      await state(`built daily-draw/result ${size.w} ${theme}`, async () => {
        await page.goto("/daily");
        await page.getByRole("button", { name: "Dig" }).click();
        await page.locator("canvas").first().waitFor({ state: "visible", timeout: 60_000 });
        await wait(500);
        await shot(page, builtDir, "daily-draw", size, theme);
        await scribble(page);
        await wait(1500);
        await shot(page, builtDir, "daily-draw-guess", size, theme);
        await page.getByRole("button", { name: /^(Bury it|Pass it)/ }).click({ timeout: 15_000 });
        await page.getByRole("button", { name: /Skip dig|See what others drew/ }).waitFor();
        await shot(page, builtDir, "daily-result", size, theme);
        await page.getByRole("button", { name: "Next round" }).waitFor({ timeout: 10_000 });
        await shot(page, builtDir, "daily-others", size, theme);
      });
      await go("rooms", "/rooms");
      await go("rooms-lobby", "/rooms/ABCD");
      await state(`built rooms-match ${size.w} ${theme}`, async () => {
        await page.goto("/rooms");
        await page.getByRole("button", { name: "Create a room" }).click();
        await page.getByRole("button", { name: "Create room", exact: true }).click();
        await page.waitForURL(/\/rooms\/[A-Z]{4}$/);
        await wait(1000);
        await shot(page, builtDir, "rooms-created", size, theme);
        const code = page.url().split("/").pop();
        const guest = await (
          await browser.newContext({
            viewport: { width: size.w, height: size.h },
            colorScheme: theme,
            baseURL: base,
          })
        ).newPage();
        await guest.goto(`/rooms/${code}`);
        await guest.getByRole("button", { name: "Ready" }).click();
        await page.getByRole("button", { name: "Start match" }).click();
        await wait(2500);
        await shot(page, builtDir, "rooms-holder", size, theme);
        await shot(guest, builtDir, "rooms-watcher", size, theme);
        await guest.context().close();
      });
      await go("board", "/board");
      await state(`built board campaign ${size.w} ${theme}`, async () => {
        await page.goto("/board");
        const link = page.locator('a[href^="/board/"]').first();
        await link.click();
        await wait(1200);
        const campaign = page.url();
        await shot(page, builtDir, "board-campaign", size, theme);
        await page.goto(`${campaign}/draw`);
        await wait(1200);
        await shot(page, builtDir, "board-draw", size, theme);
        await page.goto("/board");
        await page.getByRole("link", { name: /haunted loaf/ }).click();
        await page.waitForURL(/\/board\/[^/]+$/);
        await page.goto(`${page.url()}/vote`);
        await wait(1200);
        await shot(page, builtDir, "board-vote", size, theme);
      });
      await go("shop", "/shop");
      await go("shop-sponsor", "/shop", async () => {
        await page.locator("#sponsor").scrollIntoViewIfNeeded();
        await wait(400);
      });
      await go("profile", "/profile");
      await go("profile-guest", "/profile?scenario=guest");
      await ctx.close();
    }
  }
}

const browser = await chromium.launch();
try {
  if (which === "proto" || which === "all") await captureProto(browser);
  if (which === "built" || which === "all") await captureBuilt(browser);
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`${failures.length} state(s) failed:\n${failures.join("\n")}`);
}
console.log("capture done");
