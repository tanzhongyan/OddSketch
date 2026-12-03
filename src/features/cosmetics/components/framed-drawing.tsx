import type { ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import { CATALOGUE_SEED } from "../catalogue";

const FRAME_IDS = new Set(CATALOGUE_SEED.filter((c) => c.kind === "frame").map((c) => c.id));

/**
 * Padding (% of the box width) that keeps the drawing clear of each frame's ink. Measured by
 * rasterising each frame SVG (64 units) and taking the deepest opaque pixel from its nearest edge,
 * then adding 1 to the rounded-up value. Heavy frames (keyhole, cobweb, playtester) leave a smaller
 * drawing area. shortcut: values are measured from the SVGs on 2026-12-03, so re-measure a frame
 * after its art changes; frames missing from this map use DEFAULT_INSET.
 */
const FRAME_INSET: Record<string, number> = {
  "washi-tape": 24,
  "sticker-sheet": 27,
  "crust-frame": 25,
  "keyhole-frame": 41,
  "playtester-ribbon": 39,
  "party-streamers": 34,
  "cobweb-corner": 40,
  "gold-star-chart": 34,
  "gold-sticker-pack": 28,
  "paw-prints": 24,
};
const DEFAULT_INSET = 22;

/**
 * The frame art sits in the padding around the drawing. Unknown or missing ids, and the starter
 * Doodle Box, show the plain border with no art.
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
  const inset = FRAME_INSET[art] ?? DEFAULT_INSET;
  return (
    <div className={cn("relative w-full", className)}>
      <img
        src={`/cosmetics/${art}.svg`}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full object-fill"
      />
      <div data-frame-inset className="relative z-[1]" style={{ padding: `${inset}%` }}>
        {children}
      </div>
    </div>
  );
}
