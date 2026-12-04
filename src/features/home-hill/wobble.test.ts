import { describe, expect, it } from "vitest";
import { ART, circleToPath, ellipseToPath, LAND, rectToPath, wobble } from "./wobble";

/** Reads the output format: "M x y" then "l dx dy" pairs, each delta from the previous point. */
function points(d: string): [number, number][] {
  const out: [number, number][] = [];
  let cmd = "";
  let x = 0;
  let y = 0;
  const tokens = d.match(/[MlZ]|-?\d+(\.\d+)?/g) ?? [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] ?? "";
    if (t === "M" || t === "l") {
      cmd = t;
    } else if (t === "Z") {
    } else if (cmd === "M") {
      x = Number(t);
      y = Number(tokens[++i]);
      cmd = "l";
      out.push([x, y]);
    } else if (cmd === "l") {
      x += Number(t);
      y += Number(tokens[++i]);
      out.push([x, y]);
    }
  }
  return out;
}

describe("wobble", () => {
  it("gives the same output for the same input", () => {
    const d = "M10 10C30 0 60 40 90 10q5 5 0 20z";
    expect(wobble(d, ART)).toBe(wobble(d, ART));
    expect(wobble(d, LAND)).toBe(wobble(d, LAND));
  });

  it("moves no point more than half the scale on either axis", () => {
    // A 100-unit line split into 2-unit steps: the original points are (0,10), (2,10) ... (100,10).
    const out = points(wobble("M0 10H100", ART));
    expect(out.length).toBeGreaterThan(40);
    const limit = ART.scale / 2 + 0.05; // +0.05 for the 1-decimal rounding
    out.forEach(([x, y], i) => {
      const ox = Math.min(i * 2, 100);
      expect(Math.abs(x - ox)).toBeLessThanOrEqual(limit);
      expect(Math.abs(y - 10)).toBeLessThanOrEqual(limit);
    });
  });

  it("does not leave a straight line straight", () => {
    const out = points(wobble("M0 10H100", LAND));
    expect(out.some(([, y]) => Math.abs(y - 10) > 0.2)).toBe(true);
  });

  it("parses relative and absolute commands, arcs included", () => {
    const rel = wobble("M10 10l20 0v20h-20z", ART);
    const abs = wobble("M10 10L30 10V30H10Z", ART);
    expect(rel).toBe(abs);
    const arc = wobble("M66 24a34 34 0 1026 50 28 28 0 01-26-50z", ART);
    expect(points(arc).length).toBeGreaterThan(20);
  });

  it("parses the smooth T and S commands the art uses", () => {
    expect(points(wobble("M44 62q6 8 0 14t4 12", ART)).length).toBeGreaterThan(3);
    expect(points(wobble("M0 0C10 10 20 10 30 0s10 -10 20 0", ART)).length).toBeGreaterThan(10);
  });

  it("converts circle, ellipse and rect to closed paths", () => {
    expect(circleToPath(60, 60, 28)).toMatch(/^M/);
    expect(ellipseToPath(155, 121, 44, 11)).toMatch(/^M/);
    expect(rectToPath(14, 40, 82, 60)).toMatch(/Z$/);
    expect(points(wobble(rectToPath(14, 40, 82, 60), ART)).length).toBeGreaterThan(10);
  });
});
