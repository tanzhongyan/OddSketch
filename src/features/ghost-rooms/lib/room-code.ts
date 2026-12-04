import { roomCodeSchema } from "@repo/shared/contract";

/** A room code from a link: four capital letters, and a lower-case link still opens the room. */
export function parseRoomCode(raw: string): string | null {
  const parsed = roomCodeSchema.safeParse(raw.toUpperCase());
  return parsed.success ? parsed.data : null;
}
