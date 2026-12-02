import type { RoomCode } from "@repo/shared/contract";

/** A uniform number in [0, 1) from the platform's secure random source. */
function secureRandom(): number {
  return (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32;
}

export function generateRoomCode(random: () => number = secureRandom): RoomCode {
  let code = "";
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(random() * 26);
    code += String.fromCharCode(65 + Math.min(25, Math.max(0, idx)));
  }
  return code;
}

export async function pickFreeCode(
  isFree: (code: RoomCode) => Promise<boolean>,
  random: () => number = secureRandom,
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
