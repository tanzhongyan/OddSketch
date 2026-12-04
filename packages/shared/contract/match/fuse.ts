import type { RoomSettings } from "../room-settings";

/** The fuse never shrinks below this, nor below a start fuse that is already shorter. */
export const FUSE_FLOOR_MS = 15_000;

/** Fuse of a turn in lap `lap` (laps completed so far): the start fuse less the shrink per lap, floored. */
export function fuseMs(
  settings: Pick<RoomSettings, "fuseSeconds" | "fuseShrinkSeconds">,
  lap: number,
): number {
  const start = settings.fuseSeconds * 1000;
  const floor = Math.min(FUSE_FLOOR_MS, start);
  return Math.max(floor, start - settings.fuseShrinkSeconds * lap * 1000);
}
