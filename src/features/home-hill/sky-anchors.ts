import { type RefObject, useLayoutEffect, useState } from "react";

/** A box in CSS px, relative to the home page. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SkySigns {
  ghostRooms: Box;
  daily: Box;
  doodle: Box;
  /** The title block: heading and intro line. */
  title: Box;
  kite: Box;
}

/** Wood frame around a board: 3 px border plus 6 px padding. Wrapper positions are board positions minus this. */
const WOOD = 9;
/** Clear space between a board and the sign, title or kite it sits beside. */
const GAP = 15;
const SKY_A = { w: 320, h: 160 };
/** Board A's drawing, measured inside the board: 15 px in, 29 px down, 136 x 102. Shortcut: fixed size, upgrade if the board changes. */
const SKY_A_DRAWING = { dx: 15, dy: 29, w: 136, h: 102 };
/** Board B's drawing ends 105 px below the board top. Its top sits 107 px above the higher right sign. */
const SKY_B_ABOVE_SIGN = 107;

export interface SkyPosition {
  left: number;
  top: number;
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Where the two sky boards sit, from the measured boxes. A sits left of the Ghost Rooms sign and
 * above the Daily Dig sign, never higher than 15 px under the title block; if its drawing would sit
 * under the Daily Dig sign, it moves right past that sign. B sits 15 px right of the Kite, with its drawing
 * above the higher of the Ghost Rooms and Doodle Requests signs.
 */
export function skyBoardPositions(signs: SkySigns): { a: SkyPosition; b: SkyPosition } {
  const { ghostRooms, daily, doodle, title, kite } = signs;

  let aLeft = ghostRooms.x - GAP - SKY_A.w;
  const aTop = Math.max(daily.y - GAP - SKY_A.h, title.y + title.h + GAP);
  const aDrawing = {
    x: aLeft + SKY_A_DRAWING.dx,
    y: aTop + SKY_A_DRAWING.dy,
    w: SKY_A_DRAWING.w,
    h: SKY_A_DRAWING.h,
  };
  if (overlaps(aDrawing, daily)) aLeft = daily.x + daily.w + GAP;

  const bLeft = kite.x + kite.w + GAP;
  const bTop = Math.min(ghostRooms.y, doodle.y) - SKY_B_ABOVE_SIGN;

  return {
    a: { left: aLeft - WOOD, top: aTop - WOOD },
    b: { left: bLeft - WOOD, top: bTop - WOOD },
  };
}

function boxOf(el: Element | null | undefined, origin: DOMRect): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
}

/**
 * Board positions from the live boxes inside `main`, re-measured when the page or a sign
 * changes size (rooms appearing or leaving moves the signs). Null until every box exists.
 */
export function useSkyPositions(
  mainRef: RefObject<HTMLElement | null>,
): { a: SkyPosition; b: SkyPosition } | null {
  const [positions, setPositions] = useState<ReturnType<typeof skyBoardPositions> | null>(null);

  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const signOf = (id: string) => main.querySelector(`#${id}`)?.parentElement ?? null;
    const measure = () => {
      const origin = main.getBoundingClientRect();
      const ghostRooms = boxOf(signOf("home-rooms"), origin);
      const daily = boxOf(signOf("home-daily"), origin);
      const doodle = boxOf(signOf("home-draw"), origin);
      const title = boxOf(main.querySelector("h1")?.parentElement, origin);
      const kite = boxOf(main.querySelector('svg[viewBox="0 0 120 170"]'), origin);
      setPositions(
        ghostRooms && daily && doodle && title && kite
          ? skyBoardPositions({ ghostRooms, daily, doodle, title, kite })
          : null,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(main);
    for (const id of ["home-rooms", "home-daily", "home-draw"]) {
      const sign = signOf(id);
      if (sign) observer.observe(sign);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [mainRef]);

  return positions;
}
