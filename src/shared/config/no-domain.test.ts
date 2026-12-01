import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../../..");
const domain = ["oddsketch", "app"].join(".");
const SKIP = new Set(["node_modules"]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP.has(entry.name)) return [];
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}

describe("site domain", () => {
  it("is never written as a literal under src or packages", () => {
    const hits = ["src", "packages"]
      .flatMap((dir) => files(path.join(root, dir)))
      .filter((file) => readFileSync(file, "utf8").toLowerCase().includes(domain))
      .map((file) => path.relative(root, file));
    expect(hits).toEqual([]);
  });
});
