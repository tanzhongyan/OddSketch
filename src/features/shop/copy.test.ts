import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..", "..", "..");
const copyDirs = ["src/features/shop", "src/features/power-ups"].map((dir) => join(root, dir));

/** Source files whose strings reach players: everything but tests, stories and server code. */
function copyFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "server" ? [] : copyFiles(path);
    if (!/\.tsx?$/.test(entry.name) || /\.(test|stories)\.tsx?$/.test(entry.name)) return [];
    return [path];
  });
}

/** String literals and JSX text, without comments or import paths. */
function copyOf(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/^\s*(import|export)\b[^;]*?from\s+["'][^"']+["'];?/gm, "");
  const literals = [...code.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g)].map(
    (match) => match[1] ?? match[2] ?? match[3] ?? "",
  );
  // Text after a JSX tag; a type argument like `useState<Item | null>(null);` reads as code.
  const text = [...code.matchAll(/(?:<[A-Za-z][\w.]*(?:\s[^<>]*)?>|<\/[\w.]*>|<>)([^<>{}]+)/g)]
    .map((match) => match[1] ?? "")
    .filter((line) => /[A-Za-z]/.test(line) && !/[;=]|^\s*\(/.test(line));
  return [...literals, ...text];
}

describe("shop and power-up copy", () => {
  const files = copyDirs.flatMap(copyFiles);

  it("reads the copy of both features", () => {
    expect(files.some((file) => file.includes(join("features", "shop")))).toBe(true);
  });

  it.each(files.map((file) => [relative(root, file), file]))(
    "%s never says Buy to the player",
    (_name, file) => {
      const offending = copyOf(readFileSync(file, "utf8")).filter((line) => /\bbuy/i.test(line));
      expect(offending).toEqual([]);
    },
  );
});
