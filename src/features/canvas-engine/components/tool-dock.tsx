"use client";

import type { Cosmetic } from "@repo/shared/contract";
import { Eraser, PenLine, Trash2, Undo2 } from "lucide-react";
import type * as React from "react";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { PALETTE, PEN_SIZES } from "../constants";
import type { DrawingController } from "../hooks/use-drawing-canvas";
import { SHOWN_COLORS } from "../shortcuts";
import type { LimitHit } from "../types";

const LIMIT_MESSAGES: Record<LimitHit, string> = {
  points: "That stroke is full: start a new one",
  strokes: "Drawing is full: undo or clear",
  size: "Drawing is full: undo or clear",
};

const PLAIN_PEN = "plain-crayon";

/** An owned pen shown in the toolbar. */
type OwnedPen = { id: string; name: string; rarity: Cosmetic["rarity"] };

/** The shop's rarity colours as a border and soft glow, so a pen stands out from the plain colours. */
const PEN_EDGE: Partial<Record<Cosmetic["rarity"], string>> = {
  common: "border-rarity-common-edge shadow-[0_0_6px_var(--color-rarity-common-edge)]",
  rare: "border-rarity-rare-edge shadow-[0_0_6px_var(--color-rarity-rare-edge)]",
  epic: "border-rarity-epic-edge shadow-[0_0_6px_var(--color-rarity-epic-edge)]",
  limited: "border-rarity-limited-edge shadow-[0_0_6px_var(--color-rarity-limited-edge)]",
};

// The picker shows only SHOWN_COLORS; the rest of PALETTE stays for saved drawings.
const PEN_SWATCHES = SHOWN_COLORS.map((index) => ({ ...PALETTE[index], index }));

function ThickIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" {...props}>
      <path d="M5 19 19 5" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** A tool chip: icon over label on phones, side by side from 700 px. */
const toolClassName = cn(
  "h-auto min-h-11 min-w-0 flex-col gap-0 rounded-[12px_6px_12px_7px] border-[2.5px] border-border bg-card px-0.5 text-xs font-bold text-foreground",
  "min-[700px]:min-w-11 min-[700px]:flex-row min-[700px]:gap-1.5 min-[700px]:px-2.5 min-[700px]:text-[13px]",
  "hover:-translate-y-px hover:bg-card motion-reduce:hover:translate-none [&_svg]:size-5 min-[700px]:[&_svg]:size-[22px]",
  "aria-pressed:bg-brand-purple aria-pressed:text-brand-purple-foreground aria-pressed:hover:bg-brand-purple dark:aria-pressed:drop-shadow-[0_0_5px_var(--color-brand-purple)]",
  focusOutline,
);

/**
 * The drawing toolbar sticker: one row of swatches (44 px tall, sharing the width on phones), then Thin, Thick, Eraser, Undo and
 * Clear. Thin and Thick change only the size, so the current tool stays; a swatch shows the
 * palette colour in both themes and the selected one gets an outline.
 */
export function ToolDock({
  controller,
  className,
  pens = [],
  selectedPen = PLAIN_PEN,
  onPickPen,
  powerUps,
}: {
  controller: DrawingController;
  className?: string;
  /** The owned pens other than the starter. Plain Crayon is always added; no group without any. */
  pens?: readonly OwnedPen[];
  /** The equipped pen, drawn pressed. */
  selectedPen?: string;
  onPickPen?: (id: string) => void;
  /** Power-up control, drawn at the end of the colour row and wrapped under the colours when the row is full. */
  powerUps?: React.ReactNode;
}) {
  const { disabled } = controller;
  const penChoices = [
    { id: PLAIN_PEN, name: "Plain Crayon", edge: "" },
    ...pens.map(({ id, name, rarity }) => ({ id, name, edge: PEN_EDGE[rarity] ?? "" })),
  ];
  const pen = controller.tool === "pen";
  const sizes = [
    { label: "Thin", value: PEN_SIZES.thin, icon: <PenLine aria-hidden="true" /> },
    { label: "Thick", value: PEN_SIZES.thick, icon: <ThickIcon /> },
  ];
  return (
    <StickerCard
      className={cn(
        "gap-1 px-2 py-2 min-[700px]:gap-2 min-[700px]:px-4 min-[700px]:py-3.5",
        className,
      )}
    >
      <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
        <legend className="sr-only">Drawing tools</legend>
        <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-1 border-0 p-0">
          <legend className="sr-only">Colour</legend>
          <div className="flex w-full gap-1 min-[700px]:contents">
            {PEN_SWATCHES.map(({ index, name, hex }) => (
              <Button
                key={index}
                type="button"
                variant="ghost"
                aria-label={name}
                aria-pressed={pen && controller.color === index}
                disabled={disabled}
                onClick={() => controller.setColor(index)}
                className={cn(
                  "group size-11 min-w-0 rounded-md p-0 hover:bg-transparent max-[699px]:w-auto max-[699px]:min-w-6 max-[699px]:flex-1",
                  focusOutline,
                )}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: hex }}
                  className={cn(
                    "block aspect-square w-4/5 max-w-8 rounded-[6px_3px_7px_3px] border-[2.5px] border-border",
                    "group-aria-pressed:scale-110 group-aria-pressed:outline-3 group-aria-pressed:outline-offset-1 group-aria-pressed:outline-brand-purple-ink group-aria-pressed:outline-solid",
                  )}
                />
              </Button>
            ))}
          </div>
          {powerUps}
        </fieldset>
        {pens.length > 0 ? (
          <fieldset className="m-0 flex min-w-0 flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="text-sm font-bold text-foreground">Your pens</legend>
            {penChoices.map(({ id, name, edge }) => (
              <Button
                key={id}
                type="button"
                aria-label={name}
                aria-pressed={controller.tool === "pen" && selectedPen === id}
                disabled={disabled}
                onClick={() => {
                  controller.setTool("pen");
                  onPickPen?.(id);
                }}
                className={cn(
                  "size-11 min-w-11 rounded-full border-[2.5px] bg-card p-0 hover:bg-card",
                  edge || "border-border",
                  "aria-pressed:outline-3 aria-pressed:outline-offset-1 aria-pressed:outline-brand-purple-ink aria-pressed:outline-solid",
                  focusOutline,
                )}
              >
                <span aria-hidden="true" className="block size-4 rounded-full bg-foreground" />
              </Button>
            ))}
          </fieldset>
        ) : null}
        <div className="grid grid-cols-5 gap-1 min-[700px]:flex min-[700px]:flex-wrap min-[700px]:gap-1.5">
          {sizes.map(({ label, value, icon }) => (
            <Button
              key={label}
              type="button"
              aria-pressed={controller.size === value}
              disabled={disabled}
              onClick={() => controller.setSize(value)}
              className={toolClassName}
            >
              {icon}
              {label}
            </Button>
          ))}
          <Button
            type="button"
            aria-pressed={controller.tool === "eraser"}
            disabled={disabled}
            onClick={() => controller.setTool("eraser")}
            className={toolClassName}
          >
            <Eraser aria-hidden="true" />
            Eraser
          </Button>
          <Button
            type="button"
            disabled={disabled || !controller.canUndo}
            onClick={controller.undo}
            className={toolClassName}
          >
            <Undo2 aria-hidden="true" />
            Undo
          </Button>
          <Button
            type="button"
            disabled={disabled || controller.strokes.length === 0 || !controller.canUndo}
            onClick={controller.clear}
            className={toolClassName}
          >
            <Trash2 aria-hidden="true" />
            Clear
          </Button>
        </div>
        <p role="status" className="m-0 text-sm font-bold text-foreground empty:hidden">
          {controller.limit ? LIMIT_MESSAGES[controller.limit] : ""}
        </p>
      </fieldset>
    </StickerCard>
  );
}
