import { afterEach, describe, expect, it, vi } from "vitest";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "~/features/canvas-engine";
import { site } from "~/shared/config/site";
import { sampleRun } from "../run/fixtures";
import { buildCard, paintShareCard, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from "./share-card";

function recordingContext() {
  const texts: string[] = [];
  const images: unknown[][] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === "fillText") return (text: string) => texts.push(text);
        if (prop === "drawImage") return (...args: unknown[]) => images.push(args);
        if (prop === "createImageData")
          return () => ({ data: new Uint8ClampedArray(CANVAS_WIDTH * CANVAS_HEIGHT * 4) });
        return () => {};
      },
      set: () => true,
    },
  );
  return { ctx, texts, images };
}

function recordingCanvas() {
  const { ctx, texts, images } = recordingContext();
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return { canvas, texts, images };
}

describe("share card", () => {
  const { summary } = sampleRun([
    "crumb",
    null,
    "nugget",
    "crystal",
    "relic",
    "pebble",
    "moonstone",
  ]);

  it("builds depths and the reached layer from the rounds", () => {
    const card = buildCard(summary, { variant: "light" });
    expect(card.totalMetres).toBe(4 + 15 + 28 + 45 + 8 + 70);
    expect(card.rounds[1]).toMatchObject({ tier: null, depthMetres: 4 });
    expect(card.layerName).toBe("Clay Cellar");
    expect(card).not.toHaveProperty("label");
  });

  it("paints a 1080 by 1350 card with the title, total, layer and link, and no label", () => {
    const { canvas, texts } = recordingCanvas();
    paintShareCard(buildCard(summary, { variant: "dark" }), canvas);
    expect(canvas.width).toBe(SHARE_CARD_WIDTH);
    expect(canvas.height).toBe(SHARE_CARD_HEIGHT);
    expect(texts).toEqual(
      expect.arrayContaining([
        "OddSketch Daily Dig #7",
        "170 m deep",
        "Reached Clay Cellar",
        site.host,
      ]),
    );
    expect(texts.join(" ")).not.toContain("cat");
  });

  it("shows the account name only when given", () => {
    const withName = recordingCanvas();
    paintShareCard(buildCard(summary, { variant: "light", accountName: "Kim" }), withName.canvas);
    expect(withName.texts.some((t) => t.startsWith("Kim"))).toBe(true);
    const without = recordingCanvas();
    paintShareCard(buildCard(summary, { variant: "light" }), without.canvas);
    expect(without.texts.some((t) => t.includes("Kim"))).toBe(false);
  });

  it("is valid for a run of seven failures", () => {
    const { summary: none } = sampleRun(Array(7).fill(null));
    const card = buildCard(none, { variant: "light" });
    expect(card.totalMetres).toBe(0);
    const { canvas, texts } = recordingCanvas();
    paintShareCard(card, canvas);
    expect(texts).toContain("0 m deep");
  });
});

describe("share card thumbnails", () => {
  afterEach(() => vi.unstubAllGlobals());

  const { summary } = sampleRun(["crumb", null, "nugget"]);

  // A document stand-in: thumbnails come from `getContext`, and token reads fall back to defaults.
  function stubDocument(getContext: () => unknown) {
    vi.stubGlobal("document", {
      documentElement: {},
      createElement: () => ({ width: 0, height: 0, getContext }),
    });
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  }

  it("draws a thumbnail only for rounds that have a drawing", () => {
    const thumb = recordingContext();
    stubDocument(() => thumb.ctx);
    const built = buildCard(summary, { variant: "light" });
    const card = {
      ...built,
      rounds: built.rounds.map((r, i) => (i === 1 ? { ...r, drawing: null } : r)),
    };
    const target = recordingCanvas();
    paintShareCard(card, target.canvas);
    // Thumbnails are drawn onto the card: two drawn rounds, and round 2 has none.
    expect(target.images).toHaveLength(2);
    // Round 1 sits left of the shaft: x = 340 - 120 - 30 = 190, inset by 6 px.
    expect(target.images[0]?.[1]).toBe(196);
    // A 120 px thumbnail is drawn 108 px wide and 81 px high.
    expect(target.images[0]?.slice(3)).toEqual([108, 81]);
  });

  it("skips a thumbnail when its canvas has no 2d context and still paints the card", () => {
    stubDocument(() => null);
    const { canvas, texts } = recordingCanvas();
    paintShareCard(buildCard(summary, { variant: "light" }), canvas);
    expect(texts).toContain("OddSketch Daily Dig #7");
  });

  it("sizes but does not paint a target canvas that has no 2d context", () => {
    const canvas = { width: 0, height: 0, getContext: () => null } as unknown as HTMLCanvasElement;
    expect(() => paintShareCard(buildCard(summary, { variant: "light" }), canvas)).not.toThrow();
    expect(canvas.width).toBe(SHARE_CARD_WIDTH);
    expect(canvas.height).toBe(SHARE_CARD_HEIGHT);
  });
});
