import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { assertSeedAllowed } from "./seed-campaign";

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (
      entry.endsWith(".ts") &&
      !entry.endsWith(".test.ts") &&
      !entry.endsWith(".db.test.ts") &&
      !full.replaceAll("\\", "/").endsWith("src/server/db/schema.ts")
    ) {
      results.push(full);
    }
  }
  return results;
}

describe("seed-campaign", () => {
  it("assertSeedAllowed throws for production NODE_ENV and for VERCEL_ENV production or preview, and passes for development and test", () => {
    expect(() => assertSeedAllowed({ nodeEnv: "production", vercelEnv: undefined })).toThrow(
      /NODE_ENV/,
    );
    expect(() => assertSeedAllowed({ nodeEnv: "development", vercelEnv: "production" })).toThrow(
      /VERCEL_ENV/,
    );
    expect(() => assertSeedAllowed({ nodeEnv: "development", vercelEnv: "preview" })).toThrow(
      /VERCEL_ENV/,
    );

    expect(() => assertSeedAllowed({ nodeEnv: "development", vercelEnv: undefined })).not.toThrow();
    expect(() => assertSeedAllowed({ nodeEnv: "test", vercelEnv: undefined })).not.toThrow();
    expect(() => assertSeedAllowed({ nodeEnv: undefined, vercelEnv: "development" })).not.toThrow();
  });

  it("no file under src/ mentions isSeed or is_seed except schema.ts and tests", () => {
    const srcRoot = resolve(import.meta.dirname, "../src");
    const matches: string[] = [];
    const pattern = /\b(isSeed|is_seed)\b/;

    for (const filePath of collectTsFiles(srcRoot)) {
      const source = readFileSync(filePath, "utf8");
      if (pattern.test(source)) {
        matches.push(filePath);
      }
    }

    expect(matches).toEqual([]);
  });
});
