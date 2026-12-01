import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

type Rule = { pattern: RegExp; owners: string[] };

/** CODEOWNERS patterns as GitHub reads them: gitignore-style, the last matching line wins. */
function parseCodeowners(text: string): Rule[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const [raw = "", ...owners] = line.split(/\s+/);
      const anchored = raw.startsWith("/") || raw.slice(0, -1).includes("/");
      const body = raw.replace(/^\//, "");
      const directory = body.endsWith("/");
      const literal = (text: string) => text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
      const source = body
        .replace(/\/$/, "")
        .split("**")
        .map((part) => part.split("*").map(literal).join("[^/]*"))
        .join(".*");
      const prefix = anchored ? "^" : "^(?:.*/)?";
      const suffix = directory ? "/.*$" : "(?:/.*)?$";
      return { pattern: new RegExp(`${prefix}${source}${suffix}`), owners };
    });
}

const rules = parseCodeowners(read(".github/CODEOWNERS"));
const ownersOf = (file: string) =>
  rules
    .filter((rule) => rule.pattern.test(file))
    .at(-1)
    ?.owners.join(" ") ?? null;

describe("CODEOWNERS", () => {
  it.each([
    ["packages/shared/contract/index.ts", "@tanzhongyan @weishenl"],
    [".kiro/specs/frontend-design-direction/tasks.md", "@tanzhongyan"],
    ["workers/src/index.ts", "@tanzhongyan"],
    ["src/features/ghost-rooms/server/router.ts", "@tanzhongyan"],
    [".kiro/specs/ghost-rooms/tasks.md", "@tanzhongyan"],
    ["src/app/api/internal/powerups/void/route.ts", "@weishenl"],
    ["src/features/daily-dig/server/router.ts", "@weishenl"],
    ["src/features/daily-dig/components/daily-page.tsx", "@tanzhongyan"],
    [".kiro/specs/daily-dig/tasks.md", "@weishenl"],
    ["src/app/api/webhooks/payments/route.ts", "@weishenl"],
    ["src/app/api/cron/retention/route.ts", "@weishenl"],
    ["src/app/api/trpc/[trpc]/route.ts", "@weishenl"],
    ["src/app/daily/page.tsx", "@tanzhongyan"],
    ["README.md", "@tanzhongyan @weishenl"],
  ])("gives %s to %s", (file, owners) => {
    expect(ownersOf(file)).toBe(owners);
  });
});

describe("main ruleset", () => {
  it("requires one approval from a code owner", () => {
    const ruleset = JSON.parse(read(".github/rulesets/main.json")) as {
      rules: { type: string; parameters?: Record<string, unknown> }[];
    };
    const pullRequest = ruleset.rules.find((rule) => rule.type === "pull_request");
    expect(pullRequest?.parameters).toMatchObject({
      require_code_owner_review: true,
      required_approving_review_count: 1,
    });
  });
});

describe("repo policy", () => {
  it("allows the workers folder", () => {
    const policy = JSON.parse(read("scripts/repo-policy.json")) as { layout: { allow: string[] } };
    expect(policy.layout.allow).toContain("workers");
  });
});
