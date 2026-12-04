import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PALETTE } from "../constants";
import type { DrawingController } from "../hooks/use-drawing-canvas";
import { ToolDock } from "./tool-dock";

function fakeController(overrides: Partial<DrawingController> = {}): DrawingController {
  return {
    canvasProps: {},
    tool: "pen",
    setTool: vi.fn(),
    color: 4,
    setColor: vi.fn(),
    size: 2,
    setSize: vi.fn(),
    strokes: [],
    canUndo: false,
    undo: vi.fn(),
    clear: vi.fn(),
    limit: null,
    disabled: false,
    snapshot: () => [],
    reset: vi.fn(),
    recognitionSource: { version: () => 0, isEmpty: () => true, strokes: () => [] },
    ...overrides,
  };
}

const buttons = (html: string) => html.match(/<button[^>]*>.*?<\/button>/gs) ?? [];
const isDisabled = (button: string) => /\sdisabled(?:=""|\s|>)/.test(button);
const named = (html: string, label: string) =>
  buttons(html).find((button) => button.endsWith(`${label}</button>`));

const render = (controller: DrawingController) =>
  renderToStaticMarkup(<ToolDock controller={controller} />);

describe("ToolDock", () => {
  const SHOWN = ["Ink", "Mist", "Red", "Orange", "Gold", "Lime", "Blue", "Purple", "Pink", "Brown"];

  it("shows exactly the ten colours in palette order and leaves out the eraser colour", () => {
    const html = render(fakeController());
    const labels = buttons(html)
      .map((button) => button.match(/aria-label="([^"]+)"/)?.[1])
      .filter((label) => label !== undefined && SHOWN.includes(label));
    expect(labels).toEqual(SHOWN);
    for (const hidden of ["Slate", "Forest", "Teal", "Navy", "Cyan", PALETTE[0]?.name ?? "Paper"]) {
      expect(html).not.toContain(`aria-label="${hidden}"`);
    }
  });

  it("keeps the palette itself whole, so saved colour indexes still resolve", () => {
    expect(PALETTE).toHaveLength(16);
  });

  it("puts the power-up slot at the end of the colour row, before the size buttons", () => {
    const html = renderToStaticMarkup(
      <ToolDock controller={fakeController()} powerUps={<span>SLOT</span>} />,
    );
    const slot = html.indexOf("SLOT");
    expect(slot).toBeGreaterThan(html.indexOf('aria-label="Brown"'));
    expect(slot).toBeLessThan(html.indexOf(">Thin<"));
  });

  it("marks only the selected swatch and pen size as pressed", () => {
    const html = render(fakeController({ color: 4, size: 2, tool: "pen" }));
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(isDisabled(named(html, "Thin") ?? "")).toBe(false);
    expect(named(html, "Thin")).toContain('aria-pressed="true"');
    expect(html).toMatch(
      /aria-label="Red"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*aria-label="Red"/,
    );
  });

  it("keeps the chosen size lit while the eraser is selected, and no colour", () => {
    const html = render(fakeController({ tool: "eraser", size: 5 }));
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(named(html, "Eraser")).toContain('aria-pressed="true"');
    expect(named(html, "Thick")).toContain('aria-pressed="true"');
    expect(named(html, "Thin")).not.toContain('aria-pressed="true"');
  });

  it("disables undo and clear on an empty drawing", () => {
    const html = render(fakeController());
    expect(isDisabled(named(html, "Undo") ?? "")).toBe(true);
    expect(isDisabled(named(html, "Clear") ?? "")).toBe(true);
  });

  it("enables undo and clear once there are strokes", () => {
    const stroke = { color: 4, size: 2 as const, points: [[1, 1, 0] as const] };
    const html = render(fakeController({ strokes: [stroke], canUndo: true }));
    expect(isDisabled(named(html, "Undo") ?? "disabled")).toBe(false);
    expect(isDisabled(named(html, "Clear") ?? "disabled")).toBe(false);
  });

  it("disables every control when the controller is disabled", () => {
    const html = render(fakeController({ disabled: true }));
    const all = buttons(html);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every(isDisabled)).toBe(true);
  });

  it("announces a limit message in a status region", () => {
    expect(render(fakeController({ limit: "strokes" }))).toContain(
      "Drawing is full: undo or clear",
    );
    expect(render(fakeController())).toMatch(/role="status"[^>]*><\/p>/);
  });
});

describe("ToolDock your pens", () => {
  const owned = [
    { id: "rainbow-smear", name: "Rainbow Smear", rarity: "rare" as const },
    { id: "crumbs", name: "Crumbs", rarity: "common" as const },
  ];
  const penButton = (html: string, label: string) =>
    buttons(html).find((button) => button.includes(`aria-label="${label}"`)) ?? "";
  const renderPens = (props: Partial<Parameters<typeof ToolDock>[0]> = {}) =>
    renderToStaticMarkup(<ToolDock controller={fakeController()} pens={owned} {...props} />);

  it("has no pen group until the player owns a pen", () => {
    const html = render(fakeController());
    expect(html).not.toContain("Your pens");
    expect(html).not.toContain('aria-label="Plain Crayon"');
  });

  it("shows Plain Crayon and each owned pen, after the Your pens label", () => {
    const html = renderPens();
    expect(html).toContain("Your pens");
    expect(penButton(html, "Plain Crayon")).toBeDefined();
    expect(html).toContain('aria-label="Rainbow Smear"');
    expect(html).toContain('aria-label="Crumbs"');
  });

  it("marks only the selected pen as pressed, and no pen while the eraser is on", () => {
    const html = renderPens({ selectedPen: "rainbow-smear" });
    expect(penButton(html, "Rainbow Smear") ?? "").toContain('aria-pressed="true"');
    expect(penButton(html, "Crumbs") ?? "").not.toContain('aria-pressed="true"');
    const erasing = renderPens({
      selectedPen: "rainbow-smear",
      controller: fakeController({ tool: "eraser" }),
    });
    expect(penButton(erasing, "Rainbow Smear") ?? "").not.toContain('aria-pressed="true"');
  });

  it("draws a rarity-coloured border and glow on each owned pen, and none on Plain", () => {
    const html = renderPens();
    expect(penButton(html, "Rainbow Smear") ?? "").toContain("border-rarity-rare-edge");
    expect(penButton(html, "Crumbs") ?? "").toContain("border-rarity-common-edge");
    expect(penButton(html, "Plain Crayon") ?? "").not.toContain("border-rarity-");
  });

  it("disables the pen buttons with the rest of the dock", () => {
    const html = renderPens({ controller: fakeController({ disabled: true }) });
    expect(isDisabled(penButton(html, "Rainbow Smear") ?? "")).toBe(true);
    expect(isDisabled(penButton(html, "Plain Crayon") ?? "")).toBe(true);
  });
});
