import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FuseBalloon, type FuseBalloonProps } from "./fuse-balloon";

const html = (over: Partial<FuseBalloonProps> = {}) =>
  renderToStaticMarkup(<FuseBalloon share={0.1} fuseMs={30000} {...over} />);

const count = (text: string, needle: string) => text.split(needle).length - 1;

describe("FuseBalloon pumpkin", () => {
  it.each([
    [0.1, "calm"],
    [0.5, "wobbling"],
    [0.75, "worried"],
    [0.95, "panicked"],
  ] as const)("shows the %s face at share %s", (share, stage) => {
    expect(html({ share })).toContain(`data-face="${stage}"`);
  });

  it("grows cracks by stage: none when calm or wobbling, two when worried, four when panicked", () => {
    expect(count(html({ share: 0.1 }), "data-crack")).toBe(0);
    expect(count(html({ share: 0.5 }), "data-crack")).toBe(0);
    expect(count(html({ share: 0.75 }), "data-crack")).toBe(2);
    expect(count(html({ share: 0.95 }), "data-crack")).toBe(4);
  });

  it("draws each crack in once with an animate element, and not under reduced motion", () => {
    expect(html({ share: 0.95 })).toContain("<animate");
    expect(html({ share: 0.95, reducedMotion: true })).not.toContain("<animate");
  });

  it("puts no motion classes on the pumpkin under reduced motion", () => {
    const out = html({ share: 0.95, reducedMotion: true });
    expect(out).not.toMatch(/animate-(balloon|sweat)/);
  });

  it("shows two sweat drops only when panicked and moving", () => {
    expect(count(html({ share: 0.95 }), "animate-sweat-drop")).toBe(2);
    expect(count(html({ share: 0.75 }), "animate-sweat-drop")).toBe(0);
  });

  it("shows a fuse cord whose spark moves toward the stem as the fuse burns", () => {
    const spark = (share: number) =>
      Number(html({ share }).match(/data-fuse-spark="([\d.]+),/)?.[1] ?? Number.NaN);
    expect(spark(0.1)).toBeGreaterThan(spark(0.6));
    expect(html({ share: 0.5, outcome: "popped" })).not.toContain("data-fuse-cord");
    expect(html({ share: 0.5, outcome: "passed" })).not.toContain("data-fuse-cord");
  });

  it("keeps the spark still and shows whole seconds under reduced motion", () => {
    expect(html({ share: 0.5 })).toContain("animate-fuse-spark");
    const reduced = html({ share: 0.5, reducedMotion: true });
    expect(reduced).not.toContain("animate-fuse-spark");
    expect(reduced).toContain(">15<");
  });

  it("shows the popped face once popped", () => {
    expect(html({ share: 1, outcome: "popped" })).toContain('data-face="popped"');
  });
});
