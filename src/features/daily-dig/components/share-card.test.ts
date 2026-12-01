import { describe, expect, it } from "vitest";
import { site } from "~/shared/config/site";
import { sampleRun } from "../run/fixtures";
import { buildCard, paintShareCard, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from "./share-card";

function recordingCanvas() {
  const texts: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop) =>
        prop === "fillText"
          ? (text: string) => texts.push(text)
          : prop === "createImageData"
            ? () => ({ data: new Uint8ClampedArray(320 * 240 * 4) })
            : () => {},
      set: () => true,
    },
  );
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return { canvas, texts };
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
