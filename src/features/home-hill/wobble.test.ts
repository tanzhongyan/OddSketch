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

describe("wobble path commands", () => {
  it.each([
    ["h", "H", "M0 0h10", "M0 0H10"],
    ["v", "V", "M0 0v10", "M0 0V10"],
    ["a repeated h pair is two steps", "H", "M0 0h10 5", "M0 0H10H15"],
    ["m and l", "L", "m5 5l10 0", "M5 5L15 5"],
    [
      "T after Q reflects the control point",
      "Q",
      "M0 0Q10 10 20 0T40 0",
      "M0 0Q10 10 20 0Q30 -10 40 0",
    ],
    [
      "S after C reflects the control point",
      "C",
      "M0 0C0 10 10 10 10 0S20 -10 20 0",
      "M0 0C0 10 10 10 10 0C10 -10 20 -10 20 0",
    ],
    ["S with no preceding C uses the current point", "C", "M0 0S10 10 20 0", "M0 0C0 0 10 10 20 0"],
    ["T with no preceding Q uses the current point", "Q", "M0 0T20 0", "M0 0Q0 0 20 0"],
    ["a repeated pair after M is an implicit L", "L", "M0 0 20 0", "M0 0L20 0"],
    ["q lowercase is relative to the current point", "Q", "M10 10q5 5 10 0", "M10 10Q15 15 20 10"],
  ])("%s matches its absolute form", (_name, _kind, relative, absolute) => {
    expect(wobble(relative, ART)).toBe(wobble(absolute, ART));
  });

  it("gives an empty string for an empty path and one point for a lone moveto", () => {
    expect(wobble("", ART)).toBe("");
    expect(wobble("M5 5", ART)).toMatch(/^M[-\d.]+ [-\d.]+$/);
  });

  it("jumps straight to the end for an arc with a zero radius", () => {
    expect(points(wobble("M0 0A0 5 0 0 1 20 0", ART))).toHaveLength(2);
  });

  it("draws nothing for an arc whose end equals its start", () => {
    expect(points(wobble("M0 0A10 10 0 1 1 0 0", ART))).toHaveLength(1);
  });

  it("scales up a radius too small to reach the end point", () => {
    const out = points(wobble("M0 0A1 1 0 0 1 20 0", ART));
    const last = out[out.length - 1] ?? [0, 0];
    expect(Math.abs(last[0] - 20)).toBeLessThanOrEqual(ART.scale);
    expect(Math.max(...out.map(([, y]) => Math.abs(y)))).toBeGreaterThan(5);
  });

  it("uses the large-arc flag to pick the longer of the two arcs", () => {
    const small = points(wobble("M0 0A10 10 0 0 1 10 0", ART));
    const large = points(wobble("M0 0A10 10 0 1 1 10 0", ART));
    expect(large.length).toBeGreaterThan(small.length * 3);
  });

  it("uses the sweep flag to pick the side the arc bulges to", () => {
    const cw = wobble("M0 0A10 10 0 0 1 10 10", ART);
    const ccw = wobble("M0 0A10 10 0 0 0 10 10", ART);
    expect(cw).not.toBe(ccw);
  });

  it.each([
    ["an unknown command", "M0 0X5 5", /unsupported command X/],
    ["a path that starts with a number", "10 10L20 20", /bad path/],
    ["a number after Z with no command", "M0 0L10 0Z 5 5", /bad path/],
    ["a missing coordinate", "M0 0L5", /expected a number/],
    ["an arc flag other than 0 or 1", "M0 0A10 10 0 2 0 20 0", /expected an arc flag/],
  ])("throws on %s", (_name, d, message) => {
    expect(() => wobble(d, ART)).toThrow(message);
  });
});

describe("wobble shapes", () => {
  it("keeps zero-size circles, ellipses and rects finite", () => {
    for (const d of [
      circleToPath(10, 10, 0),
      ellipseToPath(10, 10, 0, 0),
      rectToPath(0, 0, 0, 0),
    ]) {
      const out = wobble(d, LAND);
      expect(out).not.toMatch(/NaN|Infinity/);
      expect(out).toMatch(/^M/);
    }
  });

  it("keeps the closing Z on a closed shape and gives different output per crayon", () => {
    const d = rectToPath(14, 40, 82, 60);
    expect(wobble(d, ART).endsWith("Z")).toBe(true);
    expect(wobble(d, ART)).not.toBe(wobble(d, LAND));
  });
});

describe("wobble implicit commands", () => {
  it("treats extra pairs after a relative moveto as relative linetos", () => {
    expect(wobble("m5 5 10 10", ART)).toBe(wobble("M5 5L15 15", ART));
  });

  it("starts a new subpath when a drawing command follows a closepath", () => {
    // The closepath ends subpath one; the L after it opens subpath two, so two moveto letters.
    expect(wobble("M0 0L10 0Z L20 20", ART).match(/M/g)).toHaveLength(2);
  });
});
