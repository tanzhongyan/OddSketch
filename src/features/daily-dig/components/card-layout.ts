/**
 * Places the drawing cards beside the depth scale of the end-screen shaft.
 *
 * Rounds alternate sides. Each card faces a side by a fixed 6-step cycle, so neighbours never
 * face in toward each other. A card that would touch the box above it moves down, and its dot
 * keeps the round's true depth. Overlap is checked on each card's rotated box (its tilt turns
 * the card about its dot), so tilted corners keep the gap too.
 */

export type Side = "left" | "right";
export type Facing = "left" | "right";

export interface PlacedCard {
  side: Side;
  facing: Facing;
  /** Left edge of the card itself, in the shaft's pixel space. */
  x: number;
  /** Top of the card, unrotated. At least `dotTop - cardH / 2`; larger when pushed down. */
  top: number;
  /** Lowest point of the card's rotated box, including its tags. */
  bottom: number;
  /** The round's true depth in pixels. */
  dotTop: number;
}

/** A fixed box in the same pixel space as the cards, such as a depth scale tag. Cards never cover it. */
export interface BlockedBox {
  top: number;
  bottom: number;
  x0: number;
  x1: number;
}

export interface CardLayoutInput {
  depthPx: readonly number[];
  cardW: number;
  cardH: number;
  /** Width of the tags on each card's facing side, one per round. */
  tagW: readonly number[];
  gap: number;
  centreX: number;
  offsetX: number;
  /** Boxes the cards must clear, such as the scale tags. */
  blocked?: readonly BlockedBox[];
  /** Tilt of each card in degrees, turned about its dot (the card's centre x, its true depth). Default 0. */
  tiltDeg?: readonly number[];
}

// Rounds 1 to 6 use these six entries; round 7 onwards repeats the cycle every 6 rounds.
const FACING_CYCLE: readonly Facing[] = ["right", "right", "left", "left", "left", "right"];

/** Round `i` (0-based) sits on the left when `i` is even, on the right when odd. */
export function sideFor(i: number): Side {
  return i % 2 === 0 ? "left" : "right";
}

/** Which way round `i` (0-based) faces. */
export function facingFor(i: number): Facing {
  return FACING_CYCLE[i % FACING_CYCLE.length] ?? "right";
}

/**
 * Bounding box of a rectangle after it turns by `deg` about (px, py), the way CSS `rotate` turns
 * it on screen (y points down).
 */
function rotatedBox(box: BlockedBox, px: number, py: number, deg: number): BlockedBox {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const corners = [
    [box.x0, box.top],
    [box.x1, box.top],
    [box.x1, box.bottom],
    [box.x0, box.bottom],
  ].map(([x = 0, y = 0]) => {
    const dx = x - px;
    const dy = y - py;
    return [px + dx * cos - dy * sin, py + dx * sin + dy * cos];
  });
  const xs = corners.map(([x = 0]) => x);
  const ys = corners.map(([, y = 0]) => y);
  return {
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

export function layoutCards(input: CardLayoutInput): PlacedCard[] {
  const { cardW, cardH, gap, centreX, offsetX } = input;
  // Boxes the later cards must clear: the blocked boxes, then each card's rotated box placed so far.
  const placed: BlockedBox[] = [...(input.blocked ?? [])];
  return input.depthPx.map((dotTop, i) => {
    const side = sideFor(i);
    const facing = facingFor(i);
    const tag = input.tagW[i] ?? 0;
    const tilt = input.tiltDeg?.[i] ?? 0;
    // Moving a card down by d moves its rotated box down by d * cos(tilt), so divide to close a gap exactly.
    const cos = Math.cos((tilt * Math.PI) / 180);
    const x = side === "left" ? centreX - offsetX - cardW : centreX + offsetX;
    const x0 = x - (facing === "left" ? tag : 0);
    const x1 = x + cardW + (facing === "right" ? tag : 0);
    const boxAt = (top: number) =>
      rotatedBox({ x0, x1, top, bottom: top + cardH }, centreX, dotTop, tilt);

    let top = dotTop - cardH / 2;
    let moved = true;
    while (moved) {
      moved = false;
      const box = boxAt(top);
      for (const p of placed) {
        const sharesX = p.x0 < box.x1 && box.x0 < p.x1;
        // shortcut: 1e-9 px tolerance stops float noise from creating endless tiny moves.
        const tooClose = box.top < p.bottom + gap - 1e-9 && p.top < box.bottom + gap;
        if (sharesX && tooClose) {
          top += (p.bottom + gap - box.top) / cos;
          moved = true;
          break;
        }
      }
    }
    const final = boxAt(top);
    placed.push(final);
    return { side, facing, x, top, bottom: final.bottom, dotTop };
  });
}
