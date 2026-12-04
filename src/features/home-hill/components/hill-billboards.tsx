"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { CorkBoard } from "~/shared/components/crayon/cork-board";
import { cn } from "~/shared/lib/utils";
import { NOTICE_BOARD_LEGS } from "./notice-board";

export type HillSlot = "home-billboard" | "home-hill-2" | "home-hill-3";
export type PinnedIndex = 0 | 1 | 2;
export type RenderBillboard = (slot: HillSlot, pinnedIndex: PinnedIndex) => ReactNode;

/** Gap in px between the buttons row and the top of the hill row. */
const HILL_ROW_GAP = 16;
/** A cork board is 211 px with its 35 px legs: the 140 px slot, 36 px of frame and padding, 35 px of legs. */
const CORK_BOARD_HEIGHT = 211;
/**
 * Height of the hill row in px: the gap, then the cork boards. The row sits under the buttons row,
 * and the desktop land grows by this much so the boards stand on green.
 */
export const HILL_ROW_HEIGHT = HILL_ROW_GAP + CORK_BOARD_HEIGHT;
/**
 * How far the row moves up into the empty 140 px spacer that the old bottom billboard left in the draw
 * column (the spacer is 172 px below the buttons row). The row top then sits 24 px under the buttons row,
 * which is the bottom of the signpost, so the boards start 16 px under the post.
 */
export const HILL_ROW_OVERLAP = 148;
const WIDE_QUERY = "(min-width: 1180px)";

/**
 * True at 1180 px and wider, false below, and null while unknown (on the server and during hydration).
 * While null no billboard mounts, so no slot counts a view at the wrong width.
 */
export function useWide(): boolean | null {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => null,
  );
}

/** Board 1 has no cork frame, so its space is one slot tall. */
const BARE_BOARD_HEIGHT = "h-[140px]";
const CORK_BOARD_BOX = "h-[211px]";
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
  wide: boolean | null;
  renderBillboard: RenderBillboard;
}) {
  return (
    <div
      data-hill-row=""
      style={{ height: HILL_ROW_HEIGHT }}
      className="hidden min-[1180px]:grid relative z-[2] shrink-0 min-[1180px]:-mt-[148px] grid-cols-3 items-end justify-items-center gap-x-6 px-6 pt-[16px]"
    >
      {wide ? (
        // Board 1 stands on the same line as the frames of boards 2 and 3, so its bottom sits above the legs.
        <div className={cn(BOARD_WIDTH, "mb-[35px]")}>{renderBillboard("home-billboard", 0)}</div>
      ) : (
        <div aria-hidden="true" className={cn(BOARD_WIDTH, BARE_BOARD_HEIGHT, "mb-[35px]")} />
      )}
      {wide ? (
        <CorkBoard data-no-scribble="" className={cn(BOARD_WIDTH, NOTICE_BOARD_LEGS)}>
          {renderBillboard("home-hill-2", 1)}
        </CorkBoard>
      ) : (
        <div aria-hidden="true" className={cn(BOARD_WIDTH, CORK_BOARD_BOX)} />
      )}
      {wide ? (
        <CorkBoard data-no-scribble="" className={cn(BOARD_WIDTH, NOTICE_BOARD_LEGS)}>
          {renderBillboard("home-hill-3", 2)}
        </CorkBoard>
      ) : (
        <div aria-hidden="true" className={cn(BOARD_WIDTH, CORK_BOARD_BOX)} />
      )}
    </div>
  );
}

/**
 * The bottom home billboard. It mounts only below 1180 px, where the hill row is hidden. At 1180 px
 * and wider board 1 of the hill row is the same slot, so this one is not mounted there. While the
 * width is unknown it mounts nothing and holds the slot's 140 px height, so the phone page does not jump.
 */
export function BottomBillboard({
  wide,
  renderBillboard,
}: {
  wide: boolean | null;
  renderBillboard: RenderBillboard;
}) {
  return (
    <div data-no-scribble="" className="w-full min-[1180px]:h-[140px]">
      {wide === false ? (
        renderBillboard("home-billboard", 0)
      ) : wide === null ? (
        <div
          aria-hidden="true"
          data-bottom-reserved=""
          className={cn("box-border", BOARD_WIDTH, BARE_BOARD_HEIGHT)}
        />
      ) : null}
    </div>
  );
}
