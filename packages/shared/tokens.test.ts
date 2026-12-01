import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkContrastPairs, contrastRatio, oklchToSrgb, type TokenName, tokens } from "./tokens";

interface DesignValue {
  token: string;
  theme: "light" | "dark";
  hex: string;
}

const hexPattern = /#[0-9a-fA-F]{6}\b/g;
const tokenPattern = /`([a-z][a-z0-9-]*)`/g;

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

/** Every token value named in the tables of DESIGN.md section 2. */
function designValues(): DesignValue[] {
  const doc = readFileSync(new URL("../../docs/design/DESIGN.md", import.meta.url), "utf8");
  const section = doc.split("\n## 2.")[1]?.split("\n## ")[0];
  if (!section) throw new Error("DESIGN.md has no section 2");
  const values: DesignValue[] = [];
  let header: string[] = [];
  for (const line of section.split("\n")) {
    if (!line.startsWith("|")) {
      header = [];
      continue;
    }
    const row = cells(line);
    if (header.length === 0) {
      header = row;
      continue;
    }
    if (/^-+$/.test(row[0] ?? "")) continue;
    const tokenCell = row[header.indexOf("Token")];
    if (tokenCell === undefined) continue;
    const names = [...tokenCell.matchAll(tokenPattern)].map((m) => m[1] ?? "");
    const hexes = (cell: string | undefined) => (cell ?? "").match(hexPattern) ?? [];
    const lightIdx = header.indexOf("Light");
    if (lightIdx >= 0) {
      const light = hexes(row[lightIdx]);
      const darkCell = row[header.indexOf("Dark")] ?? "";
      const dark = darkCell.trim() === "same" ? light : hexes(darkCell);
      const first = names[0] ?? "";
      const targets =
        names.length === 1 && light.length === 2 && first.startsWith("stratum-")
          ? [first, first.replace("stratum-", "stratum-hatch-")]
          : names;
      targets.forEach((token, i) => {
        const at = light.length === 1 ? 0 : i;
        const l = light[at];
        const d = dark[at];
        if (l) values.push({ token, theme: "light", hex: l });
        if (d) values.push({ token, theme: "dark", hex: d });
      });
    } else if (header.includes("Fill")) {
      const fill = hexes(row[header.indexOf("Fill")])[0];
      const text = hexes(row[header.indexOf("Text on fill")])[0];
      for (const theme of ["light", "dark"] as const) {
        if (names[0] && fill) values.push({ token: names[0], theme, hex: fill });
        if (names[1] && text) values.push({ token: names[1], theme, hex: text });
      }
    }
  }
  return values;
}

/** Template tokens with no DESIGN.md row; each takes the value of the named token. */
const aliases: Partial<Record<TokenName, TokenName>> = {
  popover: "card",
  "popover-foreground": "card-foreground",
  "secondary-foreground": "foreground",
  muted: "secondary",
  "accent-foreground": "foreground",
  "destructive-foreground": "card",
  input: "border",
  info: "brand-purple-ink",
  warning: "pumpkin-ink",
  "chart-1": "mode-daily",
  "chart-2": "mode-multiplayer",
  "chart-3": "mode-draw",
  "chart-4": "pumpkin",
  "chart-5": "tier-4",
  sidebar: "card",
  "sidebar-foreground": "foreground",
  "sidebar-primary": "primary",
  "sidebar-primary-foreground": "primary-foreground",
  "sidebar-accent": "secondary",
  "sidebar-accent-foreground": "foreground",
  "sidebar-border": "border",
  "sidebar-ring": "ring",
};

/** Tokens DESIGN.md describes in prose but does not name yet. */
const proposedExtras: readonly TokenName[] = [
  "brand-purple-foreground",
  "wood",
  "wood-ink",
  "sponsor-gold",
];

function hexChannels(hex: string): number[] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

describe("brand tokens", () => {
  it("rates black on white near the 21:1 maximum", () => {
    expect(contrastRatio("oklch(0 0 0)", "oklch(1 0 0)")).toBeGreaterThan(20);
  });

  it("converts oklch white and black to the sRGB extremes", () => {
    const white = oklchToSrgb("oklch(1 0 0)");
    const black = oklchToSrgb("oklch(0 0 0)");
    for (const channel of [white.r, white.g, white.b]) expect(channel).toBeCloseTo(1, 3);
    expect(black).toEqual({ r: 0, g: 0, b: 0 });
  });

  it("passes every text pair at WCAG AA in both themes", () => {
    const failures = checkContrastPairs().filter((r) => !r.pass);
    expect(failures).toEqual([]);
  });

  it("reads a Light and a Dark value from DESIGN.md for every token it owns", () => {
    const values = designValues();
    const missing: string[] = [];
    for (const name of Object.keys(tokens) as TokenName[]) {
      if (name in aliases || proposedExtras.includes(name)) continue;
      for (const theme of ["light", "dark"] as const) {
        if (!values.some((v) => v.token === name && v.theme === theme)) {
          missing.push(`${name} (${theme})`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("gives every alias token the value of the token it copies", () => {
    const drift = Object.entries(aliases)
      .filter(([alias, source]) => {
        const a = tokens[alias as TokenName];
        const s = tokens[source];
        return a.light !== s.light || a.dark !== s.dark;
      })
      .map(([alias, source]) => `${alias} differs from ${source}`);
    expect(drift).toEqual([]);
  });

  it("matches every DESIGN.md section 2 value within 1 per sRGB channel", () => {
    const mismatches: string[] = [];
    for (const { token, theme, hex } of designValues()) {
      if (!(token in tokens)) {
        mismatches.push(`${token} is in DESIGN.md but not in tokens.ts`);
        continue;
      }
      const value = tokens[token as TokenName][theme];
      const { r, g, b } = oklchToSrgb(value);
      const expected = hexChannels(hex);
      const off = [r, g, b].some((c, i) => Math.abs(c * 255 - (expected[i] ?? 0)) > 1);
      if (off) mismatches.push(`${token} (${theme}) is ${value}, DESIGN.md says ${hex}`);
    }
    expect(mismatches).toEqual([]);
  });

  it("keeps every Dark surface at an OKLCH chroma of 0.03 or less", () => {
    const surfaces: readonly TokenName[] = [
      "background",
      "card",
      "popover",
      "secondary",
      "muted",
      "accent",
      "sidebar",
      "sidebar-accent",
      "paper-line",
      "sky-scene",
      "shadow",
      "hole",
    ];
    const loud = surfaces
      .map((name) => ({ name, chroma: Number(tokens[name].dark.split(/[ (]/)[2]) }))
      .filter(({ chroma }) => !(chroma <= 0.03));
    expect(loud).toEqual([]);
  });

  it("keeps Dark body text on paper between 12:1 and 16:1", () => {
    const ratio = contrastRatio(tokens.foreground.dark, tokens.background.dark);
    expect(ratio).toBeGreaterThanOrEqual(12);
    expect(ratio).toBeLessThanOrEqual(16);
  });
});

/** CIELAB (D65) of a token colour. */
function lab(color: string): [number, number, number] {
  const { r, g, b } = oklchToSrgb(color);
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
  const y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B;
  const z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const f = (t: number) => (t > (6 / 29) ** 3 ? Math.cbrt(t) : t / (3 * (6 / 29) ** 2) + 4 / 29);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE76(a: string, b: string): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

describe("shaft strata", () => {
  const strata = Array.from({ length: 9 }, (_, i) => `stratum-${i + 1}` as TokenName);

  it.each(["light", "dark"] as const)("in %s, every stratum stands apart from the sky", (theme) => {
    const sky = tokens["sky-scene"][theme];
    for (const name of strata) {
      expect(deltaE76(tokens[name][theme], sky), name).toBeGreaterThanOrEqual(15);
    }
  });

  it.each(["light", "dark"] as const)("in %s, neighbouring strata stand apart", (theme) => {
    for (let i = 1; i < strata.length; i += 1) {
      const [upper, lower] = [strata[i - 1] as TokenName, strata[i] as TokenName];
      expect(
        deltaE76(tokens[upper][theme], tokens[lower][theme]),
        `${upper}/${lower}`,
      ).toBeGreaterThanOrEqual(10);
    }
  });
});
