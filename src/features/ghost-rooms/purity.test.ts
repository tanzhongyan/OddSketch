import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { roomCodeSchema } from "./index";

const FEATURE_DIR = import.meta.dirname;

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.endsWith(".ts")) {
      results.push(full);
    }
  }
  return results;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
}

describe("ghost-rooms purity", () => {
  it("pure folders import no react, react-dom, window, document or @supabase", () => {
    const pureDirs = ["lib", "realtime", "testing"];
    const files = pureDirs.flatMap((d) => collectTsFiles(path.join(FEATURE_DIR, d)));
    expect(files.length).toBeGreaterThan(0);

    const badImport = /from\s+["'](react|react-dom|@supabase\/[^"']+)["']/;
    const badGlobal = /\b(window|document|localStorage)\b/;

    for (const file of files) {
      const code = stripComments(readFileSync(file, "utf8"));
      expect(code, `${file} must not import react/supabase`).not.toMatch(badImport);
      expect(code, `${file} must not reference browser globals`).not.toMatch(badGlobal);
    }
  });

  it("index.ts has the // UI exports line and no line above it re-exports from components/ or hooks/", () => {
    const content = readFileSync(path.join(FEATURE_DIR, "index.ts"), "utf8");
    const lines = content.split(/\r?\n/);
    const uiIndex = lines.findIndex((line) => line.trim() === "// UI exports");
    expect(uiIndex).toBeGreaterThan(-1);

    const above = lines.slice(0, uiIndex).join("\n");
    expect(above).not.toMatch(/from\s+["'][^"']*(components|hooks)\//);
  });

  it("no file under the feature calls Math.random in lib/", () => {
    const libFiles = collectTsFiles(path.join(FEATURE_DIR, "lib"));
    expect(libFiles.length).toBeGreaterThan(0);

    for (const file of libFiles) {
      const code = stripComments(readFileSync(file, "utf8"));
      expect(code, `${file} must not call Math.random()`).not.toMatch(/Math\.random\s*\(/);
    }
  });

  it("exports every name of the public pure surface", async () => {
    const content = readFileSync(path.join(FEATURE_DIR, "index.ts"), "utf8");
    const pure = content.slice(0, content.indexOf("// UI exports"));
    const names = [...pure.matchAll(/export\s*\{([^}]*)\}/g)].flatMap((m) =>
      (m[1] ?? "")
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part !== "" && !part.startsWith("type "))
        .map((part) => part.split(/\s+as\s+/).at(-1) ?? part),
    );
    expect(names).toContain("roomCodeSchema");
    const barrel: Record<string, unknown> = await import("./index");
    for (const name of names) expect(barrel[name], name).toBeDefined();
    expect(roomCodeSchema.safeParse("ABCD").success).toBe(true);
    expect(roomCodeSchema.safeParse("abcd").success).toBe(false);
  });
});
