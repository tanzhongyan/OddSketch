import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

/** Extract each top-level job block under `jobs:` as raw text keyed by job id. */
function parseJobs(workflow: string): Record<string, string> {
  const jobsStart = workflow.search(/^jobs:\s*$/m);
  if (jobsStart === -1) throw new Error("No jobs: section found");
  const lines = workflow.slice(jobsStart).split(/\r?\n/).slice(1);
  const jobs: Record<string, string[]> = {};
  let current: string | null = null;
  for (const line of lines) {
    const jobHeader = line.match(/^ {2}([a-zA-Z0-9_-]+):\s*$/);
    if (jobHeader?.[1]) {
      current = jobHeader[1];
      jobs[current] = [];
      continue;
    }
    if (current) jobs[current]?.push(line);
  }
  return Object.fromEntries(Object.entries(jobs).map(([k, v]) => [k, v.join("\n")]));
}

function assertAllActionsPinnedBySha(workflow: string) {
  const usesMatches = [...workflow.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)].map((m) => m[1]);
  expect(usesMatches.length).toBeGreaterThan(0);
  for (const ref of usesMatches) {
    expect(ref, `action ${ref} must be pinned by full 40-char commit SHA`).toMatch(
      /@[0-9a-f]{40}$/,
    );
  }
}

describe("production deploy workflow", () => {
  const deployYml = read(".github/workflows/deploy.yml");
  const jobs = parseJobs(deployYml);

  it("replaces migrate.yml and triggers on push to main", () => {
    expect(existsSync(path.join(ROOT, ".github/workflows/migrate.yml"))).toBe(false);
    expect(deployYml).toMatch(/push:\s*\n\s+branches:\s*\[main\]/);
  });

  it("chains migrate -> deploy-worker -> deploy-app in environment production", () => {
    expect(Object.keys(jobs)).toEqual(["migrate", "deploy-worker", "deploy-app"]);

    expect(jobs.migrate).toMatch(/environment:\s*production/);
    expect(jobs.migrate).toContain("DATABASE_DIRECT_URL");
    expect(jobs.migrate).toContain("make db-migrate");

    expect(jobs["deploy-worker"]).toMatch(/needs:\s*\[migrate\]/);
    expect(jobs["deploy-worker"]).toMatch(/environment:\s*production/);
    expect(jobs["deploy-worker"]).toMatch(/working-directory:\s*workers/);
    expect(jobs["deploy-worker"]).toContain("wrangler deploy --env production");

    expect(jobs["deploy-app"]).toMatch(/needs:\s*\[deploy-worker\]/);
    expect(jobs["deploy-app"]).toMatch(/environment:\s*production/);
    expect(jobs["deploy-app"]).toMatch(/bunx vercel@\d+\.\d+\.\d+ deploy --prod/);
  });

  it("pins every action reference to a 40-char commit SHA", () => {
    assertAllActionsPinnedBySha(deployYml);
  });

  it("vercel.json disables main git deploy while keeping sin1 region and retention cron", () => {
    const vercel = JSON.parse(read("vercel.json")) as {
      regions?: string[];
      git?: { deploymentEnabled?: Record<string, boolean> };
      crons?: { path: string; schedule: string }[];
    };
    expect(vercel.regions).toEqual(["sin1"]);
    expect(vercel.git?.deploymentEnabled?.main).toBe(false);
    expect(vercel.crons).toEqual([{ path: "/api/cron/retention", schedule: "0 19 * * *" }]);
  });
});

describe("preview checks workflow", () => {
  const previewYml = read(".github/workflows/preview-checks.yml");
  const jobs = parseJobs(previewYml);

  it("migrates the preview database and deploys the preview Worker before running preview checks", () => {
    expect(Object.keys(jobs)).toEqual(["prepare-preview", "preview"]);
    const prepare = jobs["prepare-preview"] ?? "";
    expect(prepare).toContain("github.event.deployment.environment == 'Preview'");
    expect(prepare).toMatch(/environment:\s*preview/);
    expect(prepare).toMatch(/ref:\s*\$\{\{\s*github\.event\.deployment\.sha\s*\}\}/);
    expect(prepare).toContain("DATABASE_DIRECT_URL");
    expect(prepare).toContain("make db-migrate");
    expect(prepare).toMatch(/working-directory:\s*workers/);
    expect(prepare).toContain("wrangler deploy --env preview");
    expect(prepare.indexOf("make db-migrate")).toBeLessThan(
      prepare.indexOf("wrangler deploy --env preview"),
    );

    expect(jobs.preview).toMatch(/needs:\s*\[prepare-preview\]/);
    expect(jobs.preview).toContain("github.event.deployment.environment == 'Preview'");
  });

  it("pins every action reference in preview-checks.yml to a 40-char commit SHA", () => {
    assertAllActionsPinnedBySha(previewYml);
  });
});
