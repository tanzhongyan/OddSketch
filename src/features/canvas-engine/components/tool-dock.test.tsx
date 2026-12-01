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
  it("names every swatch after the palette and leaves out the eraser colour", () => {
    const html = render(fakeController());
    for (const swatch of PALETTE.slice(1)) expect(html).toContain(`aria-label="${swatch.name}"`);
    expect(html).not.toContain(`aria-label="${PALETTE[0]?.name}"`);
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

  it("shows only the eraser as pressed while the eraser is selected", () => {
    const html = render(fakeController({ tool: "eraser" }));
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(named(html, "Eraser")).toContain('aria-pressed="true"');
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
