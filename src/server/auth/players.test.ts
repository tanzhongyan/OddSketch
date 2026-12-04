import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { generateHandle, isGeneratedHandle } from "./players";

const cycling = (values: number[]) => {
  let index = 0;
  return () => values[index++ % values.length] ?? 0;
};

describe("generateHandle", () => {
  it("handle looks like Adjective Noun 4821", () => {
    const handle = generateHandle(cycling([0.5, 0.5, 0.4821]));
    expect(handle).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ \d{4}$/);
    expect(handle.endsWith(" 4821")).toBe(true);
  });

  it("P7: handles are valid for any random source", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 0.999999, noNaN: true }), { minLength: 1 }),
        (values) => {
          const handle = generateHandle(cycling(values));
          expect(handle.length).toBeGreaterThanOrEqual(3);
          expect(handle.length).toBeLessThanOrEqual(40);
          expect(handle).not.toMatch(/^ | $/);
          expect(handle).not.toMatch(/\p{Cc}/u);
        },
      ),
    );
  });
});

describe("isGeneratedHandle", () => {
  it("P7b: is true for every handle generateHandle makes", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 0.999999, noNaN: true }), { minLength: 1 }),
        (values) => {
          expect(isGeneratedHandle(generateHandle(cycling(values)))).toBe(true);
        },
      ),
    );
  });

  it("is false for a chosen name", () => {
    for (const name of ["Pixel Pal", "Moody Teapot", "Moody Teapot 48210", "Wild Teapot 4821"]) {
      expect(isGeneratedHandle(name), name).toBe(false);
    }
  });
});
