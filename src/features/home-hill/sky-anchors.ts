import { type RefObject, useLayoutEffect, useState } from "react";

/** A box in CSS px, relative to the home page. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  w: number;
  h: number;
}

/** Wood frame around a board: 3 px border plus 6 px padding. A frame is the board plus this on each side. */
export const WOOD = 9;
/** Free space a board's whole box keeps from the title, kite, sun, cloud, ghost and the other board. */
export const SKY_CLEARANCE = 8;
/** Free space a board's content keeps from signs, buttons, house cards, the "+N more" card and the Round card. */
export const CONTENT_CLEARANCE = 2;
/** Search step for a board's top-left corner. */
const SKY_GRID = 2;
/** Gap between board A's content and the sign, title or kite it sits beside (the a4acd07 anchor). */
const ANCHOR_GAP = 15;
/** A board's bottom may sit this far below the top of the Ghost Rooms sign at most. */
const SKY_BOTTOM_BELOW_GHOST = 40;
/** Board A's drawing inside its content box: 15 px in, 29 px down, 136 x 102. */
const SKY_A_DRAWING = { dx: 15, dy: 29, w: 136, h: 102 };

export const SKY_A_BOARD: Size = { w: 320, h: 160 };
export const SKY_B_BOARD: Size = { w: 180, h: 140 };

function frameOf(board: Size): Size {
  return { w: board.w + 2 * WOOD, h: board.h + 2 * WOOD };
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** True when `box` keeps `clearance` px from every obstacle. */
export function clears(box: Box, obstacles: readonly Box[], clearance = SKY_CLEARANCE): boolean {
  return !obstacles.some((o) =>
    overlaps(
      { x: o.x - clearance, y: o.y - clearance, w: o.w + 2 * clearance, h: o.h + 2 * clearance },
      box,
    ),
  );
}

/** The board inside its wood frame: the part a sign, button or card must never cover. */
export function contentOf(frame: Box): Box {
  return { x: frame.x + WOOD, y: frame.y + WOOD, w: frame.w - 2 * WOOD, h: frame.h - 2 * WOOD };
}

/**
 * The grid spot nearest `target` where a `size` box passes `isFree` and stays inside `area`
 * (from the origin). Null when no spot is free. Distance is measured from the box's top-left
 * corner to the target. Shortcut: a full scan on a 2 px grid, fine for two boards per page.
 */
export function findFreeSpot(
  isFree: (box: Box) => boolean,
  area: Size,
  size: Size,
  target: Point,
): Point | null {
  let best: Point | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let y = 0; y + size.h <= area.h; y += SKY_GRID) {
    for (let x = 0; x + size.w <= area.w; x += SKY_GRID) {
      if (!isFree({ x, y, w: size.w, h: size.h })) continue;
      const distance = (x - target.x) ** 2 + (y - target.y) ** 2;
      if (distance < bestDistance) {
        best = { x, y };
        bestDistance = distance;
      }
    }
  }
  return best;
}

export interface SkyLayout {
  /**
   * Whole-board obstacles: the title block, kite, sun, cloud and notice board. A board's whole
   * wood frame must clear each of them.
   */
  obstacles: readonly Box[];
  /**
   * Content-only obstacles: mode signs, buttons, house cards, the "+N more" card and the Round
   * card. Only a board's content (inside its wood frame) must clear each of them.
   */
  contentObstacles: readonly Box[];
  /** Page width, and the sky height: a board's bottom must stay at or above `area.h`. */
  area: Size;
  /** The Ghost Rooms sign: the anchor for both boards. */
  ghostRooms: Box;
  /** The Doodle Requests sign: B sits in the gap between it and the Ghost Rooms sign. */
  doodle: Box;
  /** The title block: A sits just under it. */
  title: Box;
  /** The Daily Dig sign: A's fallback sits above it. */
  daily: Box;
}

/** A board's wrapper position (its wood frame's top-left corner), or null when no spot is free. */
export interface SkyPosition {
  left: number;
  top: number;
}

/**
 * Where the two sky boards sit. A goes as near as possible to the spot just under the title block
 * above the Ghost Rooms sign. B goes as near as possible to the spot above the gap between the
 * Ghost Rooms and Doodle Requests signs. A is placed first. B's frame must clear A's content, and
 * B's content must clear A's frame. Each board is null when no free spot exists at that size.
 */
/**
 * Board A's fallback when the search finds no spot: the a4acd07 anchor. Its content sits left of
 * the Ghost Rooms sign and above the Daily Dig sign, and moves right past the Daily Dig sign when its
 * drawing would sit under it. Kept only when the whole box clears every whole obstacle and the
 * content clears every content-only obstacle, inside the sky. Null otherwise.
 * Shortcut: the title gap is 17 px to the content (the a4acd07 gap was 15 px), so the frame keeps 8 px.
 */
function anchoredA(layout: SkyLayout): Box | null {
  const { obstacles, contentObstacles, area, ghostRooms, daily, title } = layout;
  let left = ghostRooms.x - ANCHOR_GAP - SKY_A_BOARD.w;
  // The content sits 15 px under the title block, or lower when the wood frame needs 8 px clear.
  const top = Math.max(
    daily.y - ANCHOR_GAP - SKY_A_BOARD.h,
    title.y + title.h + Math.max(ANCHOR_GAP, SKY_CLEARANCE + WOOD),
  );
  const drawing = {
    x: left + SKY_A_DRAWING.dx,
    y: top + SKY_A_DRAWING.dy,
    w: SKY_A_DRAWING.w,
    h: SKY_A_DRAWING.h,
  };
  if (overlaps(drawing, daily)) left = daily.x + daily.w + ANCHOR_GAP;
  const frame = frameOf(SKY_A_BOARD);
  const box = { x: left - WOOD, y: top - WOOD, w: frame.w, h: frame.h };
  const inside = box.y >= 0 && box.y + box.h <= area.h;
  return inside &&
    clears(box, obstacles) &&
    clears(contentOf(box), contentObstacles, CONTENT_CLEARANCE)
    ? box
    : null;
}

export function skyBoardPositions(layout: SkyLayout): {
  a: SkyPosition | null;
  b: SkyPosition | null;
} {
  const { obstacles, contentObstacles, area, ghostRooms, doodle } = layout;
  const frameA = frameOf(SKY_A_BOARD);
  const frameB = frameOf(SKY_B_BOARD);
  const freeFor =
    (whole: readonly Box[], content: readonly Box[]) =>
    (box: Box): boolean =>
      clears(box, whole) && clears(contentOf(box), content, CONTENT_CLEARANCE);

  const spotA = findFreeSpot(freeFor(obstacles, contentObstacles), area, frameA, {
    x: ghostRooms.x + ghostRooms.w / 2 - frameA.w / 2,
    y: layout.title.y + layout.title.h + SKY_CLEARANCE,
  });
  const boxA = spotA ? { ...spotA, ...frameA } : anchoredA(layout);
  const spotAOut = boxA ? { x: boxA.x, y: boxA.y } : null;

  const gapCenter = (ghostRooms.x + ghostRooms.w + doodle.x) / 2;
  const spotB = findFreeSpot(
    boxA ? freeFor([...obstacles, boxA], contentObstacles) : freeFor(obstacles, contentObstacles),
    area,
    frameB,
    { x: gapCenter - frameB.w / 2, y: ghostRooms.y - SKY_CLEARANCE - frameB.h },
  );

  const toPosition = (spot: Point | null): SkyPosition | null =>
    spot ? { left: spot.x, top: spot.y } : null;
  return { a: toPosition(spotAOut), b: toPosition(spotB) };
}

function boxOf(el: Element | null | undefined, origin: DOMRect): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
}

/**
 * Obstacles inside `main`, split into whole-board and content-only. Boards are excluded.
 * Whole-board: the title block and the decorations tagged `data-sky-obstacle`. Content-only: the
 * mode signs, buttons, links, room cards and anything tagged `data-sky-content-obstacle`.
 */
function collectObstacles(
  main: HTMLElement,
  origin: DOMRect,
): { obstacles: Box[]; contentObstacles: Box[] } {
  const whole: Box[] = [];
  const content: Box[] = [];
  const push = (list: Box[], el: Element | null | undefined) => {
    const box = boxOf(el, origin);
    if (box && box.w > 0 && box.h > 0) list.push(box);
  };
  const inBoard = (el: Element) => el.closest("[data-sky-board]") !== null;
  push(whole, main.querySelector("h1")?.parentElement);
  for (const el of main.querySelectorAll("[data-sky-obstacle]")) push(whole, el);
  for (const id of ["home-rooms", "home-daily", "home-draw"]) {
    push(content, main.querySelector(`#${id}`)?.parentElement);
  }
  main
    .querySelectorAll("[data-sky-content-obstacle], button, a, [data-room-state] > *")
    .forEach((el) => {
      if (!inBoard(el)) push(content, el);
    });
  return { obstacles: whole, contentObstacles: content };
}

/**
 * Board positions from the live boxes inside `main`, re-measured when the page or a sign changes
 * size. Null until the title, the Ghost Rooms and Doodle Requests signs exist.
 */
export function useSkyPositions(
  mainRef: RefObject<HTMLElement | null>,
): { a: SkyPosition | null; b: SkyPosition | null } | null {
  const [positions, setPositions] = useState<ReturnType<typeof skyBoardPositions> | null>(null);

  useLayoutEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const signOf = (id: string) => main.querySelector(`#${id}`)?.parentElement ?? null;
    const measure = () => {
      const origin = main.getBoundingClientRect();
      const ghostRooms = boxOf(signOf("home-rooms"), origin);
      const doodle = boxOf(signOf("home-draw"), origin);
      const daily = boxOf(signOf("home-daily"), origin);
      const title = boxOf(main.querySelector("h1")?.parentElement, origin);
      if (!ghostRooms || !doodle || !daily || !title) {
        setPositions(null);
        return;
      }
      const layout = {
        ...collectObstacles(main, origin),
        // A board's bottom stays at most 40 px below the top of the Ghost Rooms sign.
        area: { w: origin.width, h: ghostRooms.y + SKY_BOTTOM_BELOW_GHOST },
        ghostRooms,
        doodle,
        title,
        daily,
      };
      setPositions(skyBoardPositions(layout));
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
