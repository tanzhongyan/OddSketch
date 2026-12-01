import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("pure modules", () => {
  it("pure modules import no React, DOM or database code", () => {
    const pureFiles = [
      "schedule.ts",
      "rotation.ts",
      "layers.ts",
      "hints.ts",
      "validity.ts",
      "rarity.ts",
      "streak.ts",
      "share.ts",
      "round.ts",
      "submit-outcome.ts",
      "pending.ts",
      "schemas/daily.ts",
    ];

    const forbiddenImports =
      /from "(react|react-dom|next[^"]*|~\/server[^"]*|drizzle-orm[^"]*|postgres)"/;
    const forbiddenGlobals = /\b(window|document|localStorage|sessionStorage)\b/;

    for (const file of pureFiles) {
      const filePath = path.join(__dirname, file);
      const content = fs.readFileSync(filePath, "utf-8");
      expect(content).not.toMatch(forbiddenImports);
      expect(content).not.toMatch(forbiddenGlobals);
    }
  });
});
