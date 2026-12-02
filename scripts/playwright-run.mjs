#!/usr/bin/env node
// Run Playwright spec files, installing Chromium first when it is missing.
// Usage: node scripts/playwright-run.mjs <smoke|theme|crawl|a11y|board>...

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runBin } from "./bin.mjs";

const root = join(import.meta.dirname, "..");
const targets = process.argv.slice(2);
if (
  targets.length === 0 ||
  !targets.every((t) => ["smoke", "theme", "crawl", "a11y", "board"].includes(t))
) {
  console.error("Usage: node scripts/playwright-run.mjs <smoke|theme|crawl|a11y|board>...");
  process.exit(2);
}

const require = createRequire(join(root, "package.json"));
const { chromium } = require("@playwright/test");
try {
  readFileSync(chromium.executablePath());
} catch {
  console.log("playwright: installing chromium (one-time)");
  const withDeps = process.platform === "linux" ? ["--with-deps"] : [];
  runBin("playwright", ["install", ...withDeps, "chromium"]);
}

runBin("playwright", ["test", ...targets.map((t) => `e2e/${t}.spec.ts`)]);
