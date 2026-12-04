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

  it("replaces migrate.yml and runs only after the CI workflow succeeds on main", () => {
    expect(existsSync(path.join(ROOT, ".github/workflows/migrate.yml"))).toBe(false);
    expect(deployYml).toMatch(/workflow_run:\s*\n\s+workflows:\s*\[CI\]/);
    expect(deployYml).toMatch(/types:\s*\[completed\]/);
    expect(deployYml).toMatch(/branches:\s*\[main\]/);
    // A direct push trigger would migrate before checks pass.
    expect(deployYml).not.toMatch(/^on:\s*\n\s+push:/m);
    // The gate is the only place that reads the workflow_run trust conditions.
    expect(jobs.gate).toContain("github.event.workflow_run.conclusion == 'success'");
  });

  it("gates on a same-repo push to main, never a fork PR, and skips a stale head_sha", () => {
    const gate = jobs.gate ?? "";
    expect(gate).toContain(
      "(github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main')",
    );
    expect(gate).toContain("github.event.workflow_run.event == 'push'");
    expect(gate).toContain("github.event.workflow_run.head_branch == 'main'");
    expect(gate).toContain(
      "github.event.workflow_run.head_repository.full_name == github.repository",
    );
    expect(gate).toMatch(/outputs:\s*\n\s+deploy:/);
    // Stale run: head_sha must equal the current tip of origin/main.
    expect(gate).toContain("git rev-parse origin/main");
    expect(gate).toContain("github.event.workflow_run.head_sha");
  });

  it("makes every deploy job depend on the gate and its output", () => {
    for (const name of ["migrate", "deploy-worker", "deploy-app"]) {
      const job = jobs[name] ?? "";
      expect(job, name).toMatch(/needs:\s*\[[^\]]*\bgate\b[^\]]*\]/);
      expect(job, name).toContain("needs.gate.outputs.deploy == 'true'");
      // No job re-implements the trust check on its own.
      expect(job, name).not.toContain("workflow_run.conclusion");
    }
    // The gate has no secrets and no environment.
    expect(jobs.gate).not.toMatch(/environment:/);
    expect(jobs.gate).not.toContain("secrets.");
  });

  it("deploys the exact commit CI checked, not the branch tip", () => {
    expect(deployYml).toMatch(
      /ref:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha \|\| github\.sha\s*\}\}/,
    );
  });

  it("documents the expand-then-contract migration rule", () => {
    expect(deployYml).toMatch(/backward compatible/i);
    expect(read("DEVELOPMENT.md")).toMatch(/backward compatible/i);
    expect(read("DEVELOPMENT.md")).toMatch(/expand/i);
  });

  it("chains migrate -> deploy-worker -> deploy-app in environment production", () => {
    expect(Object.keys(jobs)).toEqual(["gate", "migrate", "deploy-worker", "deploy-app"]);

    expect(jobs.migrate).toMatch(/environment:\s*production/);
    expect(jobs.migrate).toContain("DATABASE_DIRECT_URL");
    expect(jobs.migrate).toContain("make db-migrate");

    expect(jobs["deploy-worker"]).toMatch(/needs:\s*\[gate, migrate\]/);
    expect(jobs["deploy-worker"]).toMatch(/environment:\s*production/);
    expect(jobs["deploy-worker"]).toMatch(/working-directory:\s*workers/);
    expect(jobs["deploy-worker"]).toContain("wrangler deploy --env production");

    expect(jobs["deploy-app"]).toMatch(/needs:\s*\[gate, deploy-worker\]/);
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
    expect(vercel.crons).toEqual([
      { path: "/api/cron/retention", schedule: "0 19 * * *" },
      { path: "/api/cron/campaigns", schedule: "0 18 * * *" },
      { path: "/api/cron/payments-reconcile", schedule: "30 18 * * *" },
    ]);
  });
});

describe("preview checks workflow", () => {
  const previewYml = read(".github/workflows/preview-checks.yml");
  const jobs = parseJobs(previewYml);

  it("migrates the preview database and deploys the preview Worker before running preview checks", () => {
    expect(Object.keys(jobs)).toEqual(["same-repo", "prepare-preview", "preview"]);
    const sameRepo = jobs["same-repo"] ?? "";
    expect(sameRepo).toContain("github.event.deployment.environment == 'Preview'");
    expect(sameRepo).toContain(
      "format('{0}', github.event.check_run.pull_requests[0].head.repo.id) == github.repository_id",
    );
    const prepare = jobs["prepare-preview"] ?? "";
    expect(prepare).toMatch(/environment:\s*preview/);
    expect(prepare).toMatch(
      /ref:\s*\$\{\{\s*github\.event\.deployment\.sha \|\| github\.event\.check_run\.head_sha\s*\}\}/,
    );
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

  it("runs the secret-holding job only for a commit that heads a branch in this repository", () => {
    const sameRepo = jobs["same-repo"] ?? "";
    expect(sameRepo).not.toMatch(/secrets\./);
    expect(sameRepo).not.toMatch(/environment:/);
    expect(sameRepo).toContain("branches-where-head");
    const prepare = jobs["prepare-preview"] ?? "";
    expect(prepare).toMatch(/needs:\s*\[same-repo\]/);
    expect(prepare).toContain("needs.same-repo.outputs.ok == 'true'");
  });

  it("serialises preview migrations in one concurrency group without cancelling", () => {
    expect(previewYml).toMatch(
      /prepare-preview:[\s\S]*?concurrency:\s*\n\s+group:\s*preview-database\s*\n\s+cancel-in-progress:\s*false/,
    );
  });

  it("pins every action reference in preview-checks.yml to a 40-char commit SHA", () => {
    assertAllActionsPinnedBySha(previewYml);
  });
});
