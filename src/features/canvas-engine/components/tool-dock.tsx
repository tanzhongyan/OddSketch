"use client";

import { Chip } from "~/shared/components/crayon/chip";
import { focusOutline } from "~/shared/components/crayon/focus";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { PALETTE, PEN_SIZES } from "../constants";
import type { DrawingController } from "../hooks/use-drawing-canvas";
import type { LimitHit } from "../types";

const LIMIT_MESSAGES: Record<LimitHit, string> = {
  points: "That stroke is full: start a new one",
  strokes: "Drawing is full: undo or clear",
  size: "Drawing is full: undo or clear",
};

// Index 0 is the eraser's paper colour, so the pens are 1 to 15.
const PEN_SWATCHES = PALETTE.map((swatch, index) => ({ ...swatch, index })).filter(
  ({ index }) => index > 0,
);

const SIZES = [
  { label: "Thin", value: PEN_SIZES.thin },
  { label: "Thick", value: PEN_SIZES.thick },
] as const;

/**
 * Swatches, pen and eraser, pen sizes, undo and clear for a drawing controller. A swatch shows
 * the palette colour in both themes; the selected one gets a solid outline.
 */
export function ToolDock({
  controller,
  orientation = "row",
}: {
  controller: DrawingController;
  orientation?: "row" | "column";
}) {
  const { disabled } = controller;
  const column = orientation === "column";
  return (
    <fieldset
      className={cn(
        "m-0 min-w-0 border-0 p-0",
        "flex gap-3",
        column ? "w-fit flex-col" : "flex-wrap items-center",
      )}
    >
      <legend className="sr-only">Drawing tools</legend>
      <fieldset
        className={cn(
          "m-0 min-w-0 border-0 p-0",
          "flex flex-wrap gap-1.5",
          column && "w-[calc(3*2.75rem+2*0.375rem)]",
        )}
      >
        <legend className="sr-only">Colour</legend>
        {PEN_SWATCHES.map(({ index, name, hex }) => (
          <Button
            key={index}
            type="button"
            aria-label={name}
            aria-pressed={controller.tool === "pen" && controller.color === index}
            disabled={disabled}
            onClick={() => controller.setColor(index)}
            style={{ backgroundColor: hex }}
            className={cn(
              "size-11 rounded-full border-2 border-border p-0 hover:opacity-90",
              "aria-pressed:outline-3 aria-pressed:outline-offset-2 aria-pressed:outline-foreground aria-pressed:outline-solid",
              focusOutline,
            )}
          />
        ))}
      </fieldset>
      <fieldset className={cn("m-0 min-w-0 border-0 p-0", "flex flex-wrap gap-1.5")}>
        <legend className="sr-only">Tool</legend>
        <Chip
          selected={controller.tool === "pen"}
          disabled={disabled}
          onSelectedChange={() => controller.setTool("pen")}
          className="min-w-11"
        >
          Pen
        </Chip>
        <Chip
          selected={controller.tool === "eraser"}
          disabled={disabled}
          onSelectedChange={() => controller.setTool("eraser")}
          className="min-w-11"
        >
          Eraser
        </Chip>
      </fieldset>
      <fieldset className={cn("m-0 min-w-0 border-0 p-0", "flex flex-wrap gap-1.5")}>
        <legend className="sr-only">Pen size</legend>
        {SIZES.map(({ label, value }) => (
          <Chip
            key={label}
            selected={controller.size === value}
            disabled={disabled}
            onSelectedChange={() => controller.setSize(value)}
            className="min-w-11"
          >
            {label}
          </Chip>
        ))}
      </fieldset>
      <fieldset className={cn("m-0 min-w-0 border-0 p-0", "flex flex-wrap gap-1.5")}>
        <legend className="sr-only">Edit</legend>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !controller.canUndo}
          onClick={controller.undo}
          className={cn("h-auto min-h-11 min-w-11 px-3.5 text-base font-bold", focusOutline)}
        >
          Undo
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || controller.strokes.length === 0 || !controller.canUndo}
          onClick={controller.clear}
          className={cn("h-auto min-h-11 min-w-11 px-3.5 text-base font-bold", focusOutline)}
        >
          Clear
        </Button>
      </fieldset>
      <p role="status" className="min-h-6 text-sm font-bold text-foreground">
        {controller.limit ? LIMIT_MESSAGES[controller.limit] : ""}
      </p>
    </fieldset>
  );
}
