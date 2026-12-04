import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const APP = join(import.meta.dirname);

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/** A `fixtures` prop whose value reads the environment, such as `fixtures={env.NODE_ENV !== "production"}`. */
const ENV_FIXTURES = /\bfixtures\s*=\s*\{[^}]*\b(env|process\.env|NODE_ENV|isEnvTrue)\b/;

describe("app routes", () => {
  it("never pass fixtures derived from the environment", () => {
    const offenders = sources(APP)
      .filter((file) => ENV_FIXTURES.test(readFileSync(file, "utf8")))
      .map((file) => relative(APP, file));
    expect(offenders).toEqual([]);
  });

  it("catches the env-derived fixtures pattern", () => {
    expect(ENV_FIXTURES.test('<AccountMenu fixtures={env.NODE_ENV !== "production"} />')).toBe(
      true,
    );
    expect(ENV_FIXTURES.test("<AccountMenu />")).toBe(false);
  });
});
