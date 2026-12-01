import type { RoomSettings } from "../room-settings";

/** The fuse never burns shorter than this. */
export const FUSE_FLOOR_MS = 6000;

/** Fuse of a turn in lap `lap` (laps completed so far): the start fuse less the shrink per lap, floored. */
export function fuseMs(
  settings: Pick<RoomSettings, "fuseSeconds" | "fuseShrinkSeconds">,
  lap: number,
): number {
  return Math.max(FUSE_FLOOR_MS, (settings.fuseSeconds - settings.fuseShrinkSeconds * lap) * 1000);
}
