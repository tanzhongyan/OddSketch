/**
 * Places the drawing cards beside the depth scale of the end-screen shaft.
 *
 * Rounds alternate sides. Each card faces a side by a fixed 6-step cycle, so neighbours never
 * face in toward each other. A card that would touch the box above it moves down, and its dot
 * keeps the round's true depth.
 */

export type Side = "left" | "right";
export type Facing = "left" | "right";

export interface PlacedCard {
  side: Side;
  facing: Facing;
  /** Left edge of the card itself, in the shaft's pixel space. */
  x: number;
  /** Top of the card. At least `dotTop - cardH / 2`; larger when pushed down. */
  top: number;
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

export function layoutCards(input: CardLayoutInput): PlacedCard[] {
  const { cardW, cardH, gap, centreX, offsetX } = input;
  // Boxes the later cards must clear: the blocked boxes, then each card placed so far.
  const placed: BlockedBox[] = [...(input.blocked ?? [])];
  return input.depthPx.map((dotTop, i) => {
    const side = sideFor(i);
    const facing = facingFor(i);
    const tag = input.tagW[i] ?? 0;
    const x = side === "left" ? centreX - offsetX - cardW : centreX + offsetX;
    const x0 = x - (facing === "left" ? tag : 0);
    const x1 = x + cardW + (facing === "right" ? tag : 0);

    let top = dotTop - cardH / 2;
    let moved = true;
    while (moved) {
      moved = false;
      for (const p of placed) {
        const sharesX = p.x0 < x1 && x0 < p.x1;
        const tooClose = top < p.bottom + gap && p.top < top + cardH + gap;
        if (sharesX && tooClose) {
          top = p.bottom + gap;
          moved = true;
        }
      }
    }
    placed.push({ top, bottom: top + cardH, x0, x1 });
    return { side, facing, x, top, dotTop };
  });
}
