import { roomEligible, THEMES } from "@repo/shared/contract";

export interface RoomCategory {
  id: string;
  prompt: string;
}

/** Categories a host can put in a room's pool: the room-eligible prompt themes. */
export function roomCategories(): RoomCategory[] {
  return THEMES.filter((t) => roomEligible(t, 3)).map((t) => ({ id: t.id, prompt: t.prompt }));
}
