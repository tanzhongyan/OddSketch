import type { RoomCode } from "@repo/shared/contract";

export function generateRoomCode(random: () => number = Math.random): RoomCode {
  let code = "";
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(random() * 26);
    code += String.fromCharCode(65 + Math.min(25, Math.max(0, idx)));
  }
  return code;
}

export async function pickFreeCode(
  isFree: (code: RoomCode) => Promise<boolean>,
  random: () => number = Math.random,
  tries = 5,
): Promise<RoomCode | null> {
  for (let i = 0; i < tries; i++) {
    const candidate = generateRoomCode(random);
    if (await isFree(candidate)) {
      return candidate;
    }
  }
  return null;
}
