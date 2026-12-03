"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { cn } from "~/shared/lib/utils";

const WIDE_SKY_QUERY = "(min-width: 1180px)";

function subscribeWideSky(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE_SKY_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * True from 1180px wide. The server render and phones read false, so the sky boards mount
 * nowhere below that width and count no views there.
 */
export function useWideSky(): boolean {
  return useSyncExternalStore(
    subscribeWideSky,
    () => window.matchMedia(WIDE_SKY_QUERY).matches,
    () => false,
  );
}

/**
 * A sky billboard: a wooden frame on two crayon posts. Shown only from 1180px wide, behind
 * the mode signs (`z-[1]`), and skipped by scribbling (`data-no-scribble`).
 */
export function SkyBillboard({
  children,
  postsPx,
  className,
}: {
  children: ReactNode;
  /** Post length below the board, in px. Shortcut: fixed per board, upgrade if a board size changes. */
  postsPx: number;
  className?: string;
}) {
  return (
    <div data-no-scribble="" className={cn("absolute z-[1] hidden min-[1180px]:block", className)}>
      <div className="rounded-[4px] border-[3px] border-shadow bg-wood p-1.5 shadow-[3px_4px_0_var(--color-shadow)]">
        {children}
      </div>
      <span
        aria-hidden="true"
        style={{ height: postsPx }}
        className="absolute top-full left-[18%] w-[7px] rounded-[3px] border-2 border-shadow bg-pole"
      />
      <span
        aria-hidden="true"
        style={{ height: postsPx }}
        className="absolute top-full right-[18%] w-[7px] rounded-[3px] border-2 border-shadow bg-pole"
      />
    </div>
  );
}
