import type { LobbyCard } from "@repo/shared/contract";
import * as fc from "fast-check";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StackedVillage, Village } from "./components/village";
import { layoutVillage, type PlotLabelBox, villageColumns } from "./village-layout";

function overlaps(a: PlotLabelBox, b: PlotLabelBox): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  );
}

function sampleCard(i: number, overrides: Partial<LobbyCard> = {}): LobbyCard {
  return {
    code: `RM${String(i).padStart(2, "0")}`,
    name: `Room ${i}`,
    hostHandle: `Ghost${i}`,
    playerCount: 3,
    maxPlayers: 8,
    poolSize: 12,
    phase: "lobby",
    ...overrides,
  };
}

describe("villageColumns", () => {
  it("clamps floor(width / 100) to 4..7", () => {
    expect(villageColumns(300)).toBe(4);
    expect(villageColumns(364)).toBe(4);
    expect(villageColumns(499)).toBe(4);
    expect(villageColumns(505)).toBe(5);
    expect(villageColumns(640)).toBe(6);
    expect(villageColumns(700)).toBe(7);
    expect(villageColumns(1200)).toBe(7);
  });
});

describe("layoutVillage", () => {
  it("returns empty layout for 0 rooms", () => {
    expect(layoutVillage(0, 5, 505)).toEqual({ height: 0, plots: [], rowLedges: [] });
  });

  it("uses string-tag for 1..6 rooms and plank for 7..20 rooms", () => {
    for (let n = 1; n <= 6; n++) {
      const layout = layoutVillage(n, 5, 505);
      expect(layout.plots.every((p) => p.style === "string-tag")).toBe(true);
    }
    for (let n = 7; n <= 20; n++) {
      const layout = layoutVillage(n, 5, 505);
      expect(layout.plots.every((p) => p.style === "plank")).toBe(true);
    }
  });

  it("keeps 15 rooms under the 298 px 1440x900 sky budget and 20 rooms within +80 px", () => {
    const fifteen = layoutVillage(15, 5, 505);
    const twenty = layoutVillage(20, 5, 505);
    expect(fifteen.height).toBeLessThanOrEqual(298);
    expect(twenty.height - 298).toBeLessThanOrEqual(80);
  });

  it("P1: places every room once, keeps labels inside bounds, never overlaps labels, and no nearer house covers a label", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 4, max: 7 }),
        fc.integer({ min: 360, max: 900 }),
        (count, columns, rawWidth) => {
          const width = Math.max(columns * 90, rawWidth);
          const layout = layoutVillage(count, columns, width);

          // Every room placed once
          expect(layout.plots).toHaveLength(count);
          expect(layout.plots.map((p) => p.index).sort((a, b) => a - b)).toEqual(
            Array.from({ length: count }, (_, i) => i),
          );

          // Every label inside bounds
          for (const plot of layout.plots) {
            expect(plot.label.left).toBeGreaterThanOrEqual(0);
            expect(plot.label.left + plot.label.width).toBeLessThanOrEqual(width + 0.1);
            expect(plot.label.top).toBeGreaterThanOrEqual(0);
            expect(plot.label.top + plot.label.height).toBeLessThanOrEqual(layout.height + 0.1);
          }

          // No two labels overlap
          for (let i = 0; i < layout.plots.length; i++) {
            const first = layout.plots[i];
            if (!first) continue;
            for (let j = i + 1; j < layout.plots.length; j++) {
              const second = layout.plots[j];
              if (!second) continue;
              expect(overlaps(first.label, second.label)).toBe(false);
            }
          }

          // No house of a nearer row covers a label of a farther row
          for (const house of layout.plots) {
            const houseBox: PlotLabelBox = {
              left: house.x - house.houseWidth / 2,
              top: house.y - house.houseHeight,
              width: house.houseWidth,
              height: house.houseHeight,
            };
            for (const target of layout.plots) {
              if (target.style === "string-tag" || house.row < target.row) {
                expect(overlaps(houseBox, target.label)).toBe(false);
              }
            }
          }
        },
      ),
    );
  });

  it("P2: returns identical layouts for identical inputs", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 20 }),
        fc.integer({ min: 4, max: 7 }),
        fc.integer({ min: 360, max: 900 }),
        (count, columns, width) => {
          expect(layoutVillage(count, columns, width)).toEqual(
            layoutVillage(count, columns, width),
          );
        },
      ),
    );
  });
});

describe("Village and StackedVillage markup", () => {
  const rooms: LobbyCard[] = [
    sampleCard(1, {
      code: "OPEN",
      name: "Wheels of Doom",
      playerCount: 5,
      maxPlayers: 8,
      phase: "lobby",
    }),
    sampleCard(2, {
      code: "PLAY",
      name: "Bone Zone",
      playerCount: 6,
      maxPlayers: 8,
      phase: "playing",
    }),
    sampleCard(3, {
      code: "FULL",
      name: "Moon Pie Club",
      playerCount: 8,
      maxPlayers: 8,
      phase: "lobby",
    }),
  ];

  it("renders exact accessible names and skips links for full rooms in Village", () => {
    const html = renderToStaticMarkup(createElement(Village, { rooms }));
    const accessible = html
      .replace(/<span aria-hidden="true">[^<]*<\/span>/g, "")
      .replace(/<svg[\s\S]*?<\/svg>/g, "")
      .replace(/<[^>]+>/g, "");
    expect(html).toContain('href="/rooms/OPEN"');
    expect(accessible).toContain("Wheels of Doom, 5 of 8 players, open. Join");
    expect(html).toContain('href="/rooms/PLAY"');
    expect(accessible).toContain("Bone Zone, 6 of 8 players, playing. Watch");
    expect(html).not.toContain('href="/rooms/FULL"');
    expect(accessible).toContain("Moon Pie Club, 8 of 8 players, full");
  });

  it("shows the first 6 of 20 rooms and a +14 more link in both Village and StackedVillage", () => {
    const twenty = Array.from({ length: 20 }, (_, i) => sampleCard(i + 1));
    const desktopHtml = renderToStaticMarkup(createElement(Village, { rooms: twenty }));
    const stackedHtml = renderToStaticMarkup(createElement(StackedVillage, { rooms: twenty }));
    for (const html of [desktopHtml, stackedHtml]) {
      expect(html).toContain("+12 more rooms");
      expect(html).not.toContain("See all");
    }
    expect(stackedHtml.match(/data-room-state=/g)).toHaveLength(8);
  });
});

describe("layoutVillage edge cases", () => {
  it("centres a single room's tag across the village", () => {
    const layout = layoutVillage(1, 5, 505);
    expect(layout.plots).toHaveLength(1);
    expect(layout.plots[0]?.label).toEqual({ left: 185, top: 0, width: 136, height: 48 });
    expect(layout.rowLedges).toHaveLength(1);
    expect(layout.height).toBeGreaterThan(layout.plots[0]?.y ?? 0);
  });

  it("puts neighbouring string tags on two different levels", () => {
    const layout = layoutVillage(2, 5, 505);
    expect(layout.plots[0]?.label.top).toBe(58);
    expect(layout.plots[1]?.label.top).toBe(0);
  });

  it("switches from string tags to planks between 6 and 7 rooms", () => {
    expect(layoutVillage(6, 5, 505).plots.map((p) => p.style)).not.toContain("plank");
    const seven = layoutVillage(7, 5, 505);
    expect(seven.plots.map((p) => p.style)).not.toContain("string-tag");
    expect(seven.rowLedges).toHaveLength(2);
    expect(seven.plots.filter((p) => p.row === 0)).toHaveLength(5);
    expect(seven.plots.filter((p) => p.row === 1)).toHaveLength(2);
  });

  it("caps the room count at 20 and floors a fractional count", () => {
    expect(layoutVillage(25, 5, 505).plots).toHaveLength(20);
    expect(layoutVillage(3.7, 5, 505).plots).toHaveLength(3);
    expect(layoutVillage(-4, 5, 505)).toEqual({ height: 0, plots: [], rowLedges: [] });
  });

  it("clamps the column count to 4..7", () => {
    const narrow = layoutVillage(7, 2, 505);
    expect(narrow.plots.filter((p) => p.row === 0)).toHaveLength(4);
    const wide = layoutVillage(7, 99, 505);
    expect(wide.rowLedges).toHaveLength(1);
    expect(wide.plots.every((p) => p.row === 0)).toBe(true);
  });

  it("never lays out narrower than cols * 60 px, so labels stay on the village", () => {
    const layout = layoutVillage(7, 6, 100);
    for (const plot of layout.plots) {
      expect(plot.label.left).toBeGreaterThanOrEqual(0);
      expect(plot.label.left + plot.label.width).toBeLessThanOrEqual(360 + 0.1);
    }
  });
});
