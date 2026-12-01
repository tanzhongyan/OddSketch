import type { UserId } from "@repo/shared/contract";

export const GATES = {
  stroke: 50,
  guesses: 250,
  chat: 1000,
  chatReceive: 800,
  roomCard: 2000,
  syncRequest: 2000,
} as const;

export function createRateGate(
  minGapMs: number,
  now: () => number,
): {
  tryPass(): boolean;
  msUntilReady(): number;
} {
  let lastPassTime: number | null = null;

  return {
    tryPass(): boolean {
      const current = now();
      if (lastPassTime === null || current - lastPassTime >= minGapMs) {
        lastPassTime = current;
        return true;
      }
      return false;
    },
    msUntilReady(): number {
      if (lastPassTime === null) {
        return 0;
      }
      const elapsed = now() - lastPassTime;
      return Math.max(0, minGapMs - elapsed);
    },
  };
}

export function createReceiveGate(
  minGapMs: number,
  now: () => number,
): {
  accept(senderId: UserId): boolean;
} {
  const lastPassTimes = new Map<UserId, number>();

  return {
    accept(senderId: UserId): boolean {
      const current = now();
      const last = lastPassTimes.get(senderId);
      if (last === undefined || current - last >= minGapMs) {
        lastPassTimes.set(senderId, current);
        return true;
      }
      return false;
    },
  };
}
