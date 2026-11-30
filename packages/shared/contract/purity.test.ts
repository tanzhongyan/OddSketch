import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as contract from "./index";

const contractDir = import.meta.dirname;
const sharedDir = path.resolve(contractDir, "..");

const sourceFiles = () =>
  (readdirSync(contractDir, { recursive: true }) as string[]).filter(
    (file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file),
  );

const importSpecifiers = (source: string) =>
  [
    ...source.matchAll(
      /(?:\bfrom\s*|\bimport\s*\(?\s*|\bexport\s[^;]*?\bfrom\s*)["']([^"']+)["']/g,
    ),
  ].map((match) => match[1] as string);

describe("contract purity", () => {
  it("has source files to check", () => {
    expect(sourceFiles()).toContain("index.ts");
  });

  it("imports only zod and relative paths inside packages/shared", () => {
    for (const file of sourceFiles()) {
      const source = readFileSync(path.join(contractDir, file), "utf8");
      for (const specifier of importSpecifiers(source)) {
        if (specifier === "zod") continue;
        expect(specifier.startsWith("."), `${file} imports ${specifier}`).toBe(true);
        const target = path.resolve(contractDir, path.dirname(file), specifier);
        expect(target.startsWith(`${sharedDir}${path.sep}`), `${file} imports ${specifier}`).toBe(
          true,
        );
      }
    }
  });

  it("uses no DOM, Node or Cloudflare globals", () => {
    for (const file of sourceFiles()) {
      const source = readFileSync(path.join(contractDir, file), "utf8");
      expect(source, file).not.toMatch(
        /\b(?:window|document|process|Buffer|caches|DurableObject)\b/,
      );
    }
  });

  it("exports the skeleton names from the barrel", () => {
    for (const name of [
      "roomCodeSchema",
      "userIdSchema",
      "themeIdSchema",
      "labelSchema",
      "dateSchema",
      "cosmeticIdSchema",
      "APP_ERROR_CODES",
      "ROOM_ERROR_CODES",
      "SUBMIT_REJECT_REASONS",
      "CLOSE_CODES",
      "CONFIRM_CONFIDENCE_MIN",
      "drawingSchema",
      "strokeSchema",
      "canvasOpSchema",
      "validateDrawing",
      "drawingByteSize",
    ]) {
      expect(contract, name).toHaveProperty(name);
    }
  });
});
