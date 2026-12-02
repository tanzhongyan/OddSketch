"use client";

import { Eye, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import type { PeekDoodle, PeekFile } from "../peek-file";

const CANVAS_SIZE = 96;
const PAD = 6;
const DRAW_SPAN = CANVAS_SIZE - PAD * 2;
/** 16 px on 256 px matches the QuickDraw CNN input stroke weight (S26). */
const STROKE_WIDTH = (16 / 256) * DRAW_SPAN;
const SKELETON_SLOTS = ["a", "b", "c", "d", "e", "f"];

function DoodleCanvas({ doodle, label }: { doodle: PeekDoodle; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const style = getComputedStyle(canvas);
    const ink = style.getPropertyValue("--rarity-ink").trim() || style.color;
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = STROKE_WIDTH;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const scale = DRAW_SPAN / 255;
    for (const [xs, ys] of doodle.strokes) {
      if (xs.length === 0) continue;
      ctx.beginPath();
      const x0 = PAD + (xs[0] ?? 0) * scale;
      const y0 = PAD + (ys[0] ?? 0) * scale;
      ctx.moveTo(x0, y0);
      if (xs.length === 1) {
        ctx.arc(x0, y0, STROKE_WIDTH / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let i = 1; i < xs.length; i++) {
          ctx.lineTo(PAD + (xs[i] ?? 0) * scale, PAD + (ys[i] ?? 0) * scale);
        }
        ctx.stroke();
      }
    }
  }, [doodle]);

  return (
    <canvas
      ref={ref}
      width={CANVAS_SIZE}
      height={CANVAS_SIZE}
      role="img"
      aria-label={label}
      className="block size-24 shrink-0 rounded-md border-2 border-border bg-chip"
    />
  );
}

export interface PeekPanelProps {
  /** QuickDraw class name shown as the panel heading. */
  className: string;
  status: "loading" | "ready" | "error";
  file: PeekFile | null;
  onRetry?: () => void;
  onClose: () => void;
  panelClassName?: string;
}

/**
 * Reference_Peek panel: draws six 96 px Quick, Draw! doodles with the class name and CC BY 4.0
 * attribution. Sits beside the canvas from 700 px and scrolls as a horizontal strip on phones.
 */
export function PeekPanel({
  className: targetClass,
  status,
  file,
  onRetry,
  onClose,
  panelClassName,
}: PeekPanelProps) {
  return (
    <StickerCard
      role="region"
      aria-label={`Reference peek: ${targetClass}`}
      className={cn("gap-2.5 p-3 min-[700px]:max-w-xs min-[700px]:p-3.5", panelClassName)}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 flex min-w-0 items-center gap-2 font-heading text-2xl leading-tight">
          <Eye aria-hidden="true" className="size-5 shrink-0 text-brand-purple-ink" />
          <span className="truncate">Peek: {targetClass}</span>
        </h2>
        <Button
          variant="ghost"
          type="button"
          aria-label="Close peek"
          onClick={onClose}
          className={cn(
            "min-h-11 min-w-11 shrink-0 rounded-md border-2 border-border p-0 text-card-foreground",
            focusOutline,
          )}
        >
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>

      {status === "loading" ? (
        <div
          role="status"
          aria-label={`Loading ${targetClass} doodles`}
          className="flex flex-nowrap gap-2 overflow-x-auto pb-1 min-[700px]:grid min-[700px]:grid-cols-2 min-[700px]:overflow-visible"
        >
          {SKELETON_SLOTS.map((slot) => (
            <Skeleton key={slot} className="size-24 shrink-0 rounded-md" />
          ))}
        </div>
      ) : null}

      {status === "error" ? (
        <div role="alert" className="flex flex-col gap-2.5 py-1">
          <p className="m-0 font-bold text-error">Could not load reference doodles.</p>
          {onRetry ? (
            <CrayonButton tone="daily" onClick={onRetry} className="min-h-11 self-start text-xl">
              Retry
            </CrayonButton>
          ) : null}
        </div>
      ) : null}

      {status === "ready" && file ? (
        <ul
          aria-label={`Reference doodles for ${targetClass}`}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: horizontal phone strip must be keyboard scrollable
          tabIndex={0}
          className={cn(
            "m-0 flex list-none flex-nowrap gap-2 overflow-x-auto p-0.5 pb-1.5 min-[700px]:grid min-[700px]:grid-cols-2 min-[700px]:justify-items-center min-[700px]:overflow-visible",
            focusOutline,
          )}
        >
          {file.doodles.map((doodle, index) => (
            <li key={doodle.key} className="shrink-0">
              <DoodleCanvas doodle={doodle} label={`${targetClass} doodle ${index + 1}`} />
            </li>
          ))}
        </ul>
      ) : null}

      <p className="m-0 text-xs leading-relaxed text-muted-foreground">
        Doodles from{" "}
        <a
          href="https://quickdraw.withgoogle.com/data"
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "font-bold text-brand-purple-ink underline decoration-wavy underline-offset-2",
            focusOutline,
          )}
        >
          Quick, Draw!
        </a>{" "}
        by Google,{" "}
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "font-bold whitespace-nowrap text-brand-purple-ink underline decoration-wavy underline-offset-2",
            focusOutline,
          )}
        >
          CC BY 4.0
        </a>
        .
      </p>
    </StickerCard>
  );
}
