import type { MoveStyle } from "./dig-fx";
import { HIT_STOP_MS, SWING_MS } from "./motion";

/** The keyframes of each tool's move, from wind-up through strike and back (R5 table). */
export const MOVES: Record<MoveStyle, Keyframe[]> = {
  scoop: [
    { transform: "rotate(-40deg)" },
    { transform: "rotate(12deg) translateY(4px)" },
    { transform: "rotate(0deg)" },
  ],
  pick: [
    { transform: "rotate(-70deg) translateX(-6px)" },
    { transform: "rotate(25deg) translateX(6px)" },
    { transform: "rotate(0deg)" },
  ],
  // The bit meets the face at a half turn.
  drill: [
    { transform: "rotate(0deg)" },
    { transform: "rotate(180deg)" },
    { transform: "rotate(360deg)" },
  ],
  // Hammer and truck meet the ground at rest (translateY 0), after the lift.
  hammer: [
    { transform: "translateY(0)" },
    { transform: "translateY(-3px)" },
    { transform: "translateY(0)" },
    { transform: "translateY(-3px)" },
    { transform: "translateY(0)" },
  ],
  truck: [
    { transform: "translateY(0)" },
    { transform: "translateY(-8px)" },
    { transform: "translateY(0)" },
    { transform: "translateY(-3px)" },
    { transform: "translateY(0)" },
  ],
};

/** The index in `MOVES` of the frame where the tool touches the dig face. */
export const STRIKE_FRAME: Record<MoveStyle, number> = {
  scoop: 1,
  pick: 1,
  drill: 1,
  hammer: 2,
  truck: 2,
};

/**
 * Keyframes for one hit (R1): the strike pose is held for HIT_STOP_MS, then the move carries on
 * from the frames after the strike.
 */
export function hitKeyframes(style: MoveStyle): Keyframe[] {
  const strike = MOVES[style][STRIKE_FRAME[style]];
  const hold = HIT_STOP_MS / (HIT_STOP_MS + SWING_MS);
  const after = MOVES[style].slice(STRIKE_FRAME[style] + 1);
  return [{ ...strike, offset: 0 }, { ...strike, offset: hold }, ...after];
}
