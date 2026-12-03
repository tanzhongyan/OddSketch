#!/usr/bin/env node
// Run Playwright spec files, installing Chromium first when it is missing.
// Usage: node scripts/playwright-run.mjs <all|smoke|theme|crawl|a11y|board>...

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { runBin } from "./bin.mjs";

const root = join(import.meta.dirname, "..");
const targets = process.argv.slice(2);
// "all" runs every spec under e2e/ (the full `make e2e` set).
const SPECS = ["smoke", "theme", "crawl", "a11y", "board"];
if (targets.length === 0 || !targets.every((t) => t === "all" || SPECS.includes(t))) {
  console.error("Usage: node scripts/playwright-run.mjs <all|smoke|theme|crawl|a11y|board>...");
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

const files = targets.includes("all")
  ? process.env.PREVIEW_URL
    ? ["e2e/smoke.spec.ts", "e2e/theme.spec.ts", "e2e/admin-gate.spec.ts"]
    : []
  : targets.map((t) => `e2e/${t}.spec.ts`);
runBin("playwright", ["test", ...files]);
