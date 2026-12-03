import type { ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import { CATALOGUE_SEED } from "../catalogue";

const FRAME_IDS = new Set(CATALOGUE_SEED.filter((c) => c.kind === "frame").map((c) => c.id));

/**
 * The frame art sits in the padding around the drawing. The frame art is drawn in a 64-unit box
 * with its inner edge at 9 units, so 14% padding keeps the drawing clear of the frame line.
 * Unknown or missing ids, and the starter Doodle Box, show the plain border with no art.
 */
export function FramedDrawing({
  frame,
  children,
  className,
}: {
  frame: string | null;
  children: ReactNode;
  className?: string;
}) {
  const art = frame && frame !== "doodle-box" && FRAME_IDS.has(frame) ? frame : null;
  if (!art) return <div className={cn("w-full", className)}>{children}</div>;
  return (
    <div className={cn("relative w-full", className)}>
      <img
        src={`/cosmetics/${art}.svg`}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full object-fill"
      />
      <div data-frame-inset className="relative p-[14%]">
        {children}
      </div>
    </div>
  );
}
