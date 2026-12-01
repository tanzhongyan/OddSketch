import { ROOM_THEMES } from "@repo/shared/contract";

export interface RoomCategory {
  id: string;
  prompt: string;
}

/** Categories a host can put in a room's pool: the themes the Room object deals from. */
export function roomCategories(): RoomCategory[] {
  return ROOM_THEMES.map((t) => ({ id: t.id, prompt: t.prompt }));
}
