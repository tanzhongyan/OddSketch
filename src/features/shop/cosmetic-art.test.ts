import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const cosmeticsDir = join(import.meta.dirname, "..", "..", "..", "public", "cosmetics");

/** Cosmetic art is drawn at 512 px so it stays sharp when the profile enlarges it (R3). */
describe("cosmetic svg art", () => {
  const files = readdirSync(cosmeticsDir).filter((name) => name.endsWith(".svg"));

  it("finds the cosmetic art", () => {
    expect(files.length).toBe(53);
  });

  it.each(files)("%s declares 512 px and the 64 unit viewBox", (name) => {
    const root = readFileSync(join(cosmeticsDir, name), "utf8").match(/<svg\b[^>]*>/)?.[0] ?? "";
    expect(root).toContain('width="512"');
    expect(root).toContain('height="512"');
    expect(root).toContain('viewBox="0 0 64 64"');
  });
});
