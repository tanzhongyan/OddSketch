import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const runbook = readFileSync(path.join(ROOT, "RUNBOOK.md"), "utf8");

function sectionOf(doc: string, heading: string): string {
  const marker = `## ${heading}`;
  const start = doc.indexOf(marker);
  if (start === -1) throw new Error(`Missing section "${marker}" in RUNBOOK.md`);
  const rest = doc.slice(start + marker.length);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

const EXPECTED_CHECKS = [
  "Gates",
  "Licences and security",
  "Template debt",
  "Env matrix matches the code",
  "Production app variables",
  "Worker secrets",
  "Supabase Auth config",
  "Auth providers live",
  "Migrations applied",
  "RLS on every table",
  "No public policies",
  "App health",
  "Worker health",
  "Socket refuses a bad token",
  "Admin hidden",
  "No hard-coded domain",
  "Cloudflare spend policies",
  "Spike S2 on production",
  "Restore drill",
];

describe("RUNBOOK.md", () => {
  it("contains no Docker references", () => {
    expect(runbook).not.toMatch(/docker/i);
  });

  it("documents deploy.yml and preview-checks.yml under Deploy, with no migrate.yml", () => {
    const deploy = sectionOf(runbook, "Deploy");
    expect(deploy).toContain(".github/workflows/deploy.yml");
    expect(deploy).toContain(".github/workflows/preview-checks.yml");
    expect(deploy).toContain("wrangler deploy --env production");
    expect(deploy).toContain("vercel deploy --prod");
    expect(deploy).not.toContain("migrate.yml");
  });

  it("documents rotating WORKER_SECRET and POWERUP_PROOF_SECRET in app and Worker together", () => {
    const rotate = sectionOf(runbook, "Rotate secrets");
    expect(rotate).toContain("WORKER_SECRET");
    expect(rotate).toContain("POWERUP_PROOF_SECRET");
    expect(rotate).toContain("wrangler secret put");
    expect(rotate).toContain("Vercel");
  });

  it("documents Cloudflare spend policies for Workers and Durable Objects with Q12 amounts", () => {
    const spend = sectionOf(runbook, "Spend & Load");
    expect(spend).toContain(
      "cf billing spend-policies create --product durable_objects --type usage_block --amount 20",
    );
    expect(spend).toContain(
      "cf billing spend-policies create --product durable_objects --type notification --amount 10",
    );
    expect(spend).toContain(
      "cf billing spend-policies create --product workers --type usage_block --amount 10",
    );
    expect(spend).toContain(
      "cf billing spend-policies create --product workers --type notification --amount 5",
    );
  });

  it("lists every Launch checklist check in exact order, each with one backticked command and pass condition", () => {
    const checklist = sectionOf(runbook, "Launch checklist");
    const rows = checklist
      .split(/\r?\n/)
      .filter((line) => line.startsWith("|"))
      .map((line) =>
        line
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim()),
      )
      .filter(
        (cells) => cells.length === 3 && cells[0] !== "Check" && !/^-+$/.test(cells[0] ?? ""),
      );

    expect(rows.map((cells) => cells[0])).toEqual(EXPECTED_CHECKS);
    for (const [check, command, passWhen] of rows) {
      expect(command, `command for "${check}"`).toMatch(/^`[^`]+`$/);
      expect(passWhen?.length ?? 0, `pass condition for "${check}"`).toBeGreaterThan(0);
    }
  });
});
