import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BottomBillboard, HillRow } from "./hill-billboards";

function slotProbe() {
  const calls: [string, number][] = [];
  const renderBillboard = vi.fn(
    (slot: "home-billboard" | "home-hill-2" | "home-hill-3", pinned: 0 | 1 | 2) => {
      calls.push([slot, pinned]);
      return createElement("i", { "data-probe": slot }, slot);
    },
  );
  return { calls, renderBillboard };
}

describe("HillRow", () => {
  it("mounts the three boards in order at 1180 px and up, with pinned index 0 to 2", () => {
    const { calls, renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(createElement(HillRow, { wide: true, renderBillboard }));
    expect(calls).toEqual([
      ["home-billboard", 0],
      ["home-hill-2", 1],
      ["home-hill-3", 2],
    ]);
    expect(html).toContain('data-probe="home-billboard"');
    expect(html).toContain('data-probe="home-hill-2"');
    expect(html).toContain('data-probe="home-hill-3"');
  });

  it("puts boards 2 and 3 on cork frames and leaves board 1 bare", () => {
    const { renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(createElement(HillRow, { wide: true, renderBillboard }));
    expect(html.match(/data-cork-board/g)).toHaveLength(2);
  });

  it("mounts no board below 1180 px and keeps the row's space", () => {
    const { calls, renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(createElement(HillRow, { wide: false, renderBillboard }));
    expect(calls).toEqual([]);
    expect(html).not.toContain("data-probe");
    expect(html).toContain("hidden");
    expect(html).toContain("min-[1180px]:grid");
  });

  it("mounts no board while the width is unknown and keeps the row's space", () => {
    const { calls, renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(createElement(HillRow, { wide: null, renderBillboard }));
    expect(calls).toEqual([]);
    expect(html).not.toContain("data-probe");
    expect(html).toContain("min-[1180px]:grid");
  });
});

describe("BottomBillboard", () => {
  it("mounts below 1180 px with pinned index 0", () => {
    const { calls, renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(
      createElement(BottomBillboard, { wide: false, renderBillboard }),
    );
    expect(calls).toEqual([["home-billboard", 0]]);
    expect(html).toContain('data-probe="home-billboard"');
  });

  it("does not mount at 1180 px and up, because board 1 of the hill row is the same slot", () => {
    const { calls, renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(
      createElement(BottomBillboard, { wide: true, renderBillboard }),
    );
    expect(calls).toEqual([]);
    expect(html).not.toContain("data-probe");
  });

  it("keeps an empty 140 px spacer at 1180 px and up, so the page keeps its height", () => {
    const { renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(
      createElement(BottomBillboard, { wide: true, renderBillboard }),
    );
    expect(html).toContain("min-[1180px]:h-[140px]");
    expect(html).not.toContain("min-[1180px]:hidden");
  });

  it("mounts nothing while the width is unknown, and reserves the 140 px slot height", () => {
    const { calls, renderBillboard } = slotProbe();
    const html = renderToStaticMarkup(
      createElement(BottomBillboard, { wide: null, renderBillboard }),
    );
    expect(calls).toEqual([]);
    expect(html).not.toContain("data-probe");
    expect(html).toContain("h-[140px]");
  });
});
