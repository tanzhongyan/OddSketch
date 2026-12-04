"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { CorkBoard } from "~/shared/components/crayon/cork-board";
import { cn } from "~/shared/lib/utils";
import { NOTICE_BOARD_LEGS } from "./notice-board";

export type HillSlot = "home-billboard" | "home-hill-2" | "home-hill-3";
export type PinnedIndex = 0 | 1 | 2;
export type RenderBillboard = (slot: HillSlot, pinnedIndex: PinnedIndex) => ReactNode;

/**
 * Height of the hill row in px: 72 px of clear space under the subtitle (the kite and clouds end there),
 * then the 260 px boards. The far hill band is raised by this much to make room for the row.
 */
export const HILL_ROW_HEIGHT = 332;
const WIDE_QUERY = "(min-width: 1180px)";

/** True at 1180 px and wider. False on the server, so the slots mount only after hydration. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => false,
  );
}

/** Board 1 has no cork frame, so its space is one slot tall. */
const BARE_BOARD_HEIGHT = "h-[140px]";
/** A cork board is the slot (140 px) plus the 6 px frame, 12 px panel padding and 70 px of legs. */
const CORK_BOARD_HEIGHT = "h-[246px]";
const BOARD_WIDTH = "w-full max-w-[480px]";

/**
 * The row of three billboards on the hill, 1180 px and wider. Its space is reserved on every render,
 * but a board's slot mounts only when `wide` is true, so each slot mounts once and counts its own views.
 * Board 1 is today's home billboard; boards 2 and 3 are cork boards.
 */
export function HillRow({
  wide,
  renderBillboard,
}: {
  wide: boolean;
  renderBillboard: RenderBillboard;
}) {
  return (
    <div
      data-hill-row=""
      style={{ height: HILL_ROW_HEIGHT }}
      className="hidden min-[1180px]:grid grid-cols-3 items-end justify-items-center gap-x-6 px-6 pt-[72px]"
    >
      {wide ? (
        renderBillboard("home-billboard", 0)
      ) : (
        <div aria-hidden="true" className={cn(BOARD_WIDTH, BARE_BOARD_HEIGHT)} />
      )}
      {wide ? (
        <CorkBoard data-no-scribble="" className={cn(BOARD_WIDTH, NOTICE_BOARD_LEGS)}>
          {renderBillboard("home-hill-2", 1)}
        </CorkBoard>
      ) : (
        <div aria-hidden="true" className={cn(BOARD_WIDTH, CORK_BOARD_HEIGHT)} />
      )}
      {wide ? (
        <CorkBoard data-no-scribble="" className={cn(BOARD_WIDTH, NOTICE_BOARD_LEGS)}>
          {renderBillboard("home-hill-3", 2)}
        </CorkBoard>
      ) : (
        <div aria-hidden="true" className={cn(BOARD_WIDTH, CORK_BOARD_HEIGHT)} />
      )}
    </div>
  );
}

/**
 * The bottom home billboard. It mounts only below 1180 px, where the hill row is hidden. At 1180 px
 * and wider board 1 of the hill row is the same slot, so this one is not mounted there.
 */
export function BottomBillboard({ wide, children }: { wide: boolean; children: ReactNode }) {
  return (
    <div data-no-scribble="" className="w-full min-[1180px]:hidden">
      {wide ? null : children}
    </div>
  );
}
