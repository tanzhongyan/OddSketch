import type { UserId } from "@repo/shared/contract";

export const GRACE_MS = 20000;

export interface GraceTracker {
  left(id: UserId): void;
  returned(id: UserId): boolean;
  expired(): UserId[];
  pending(): UserId[];
}

export function createGraceTracker(now: () => number): GraceTracker {
  const tracked = new Map<UserId, number>();

  return {
    left(id: UserId): void {
      if (!tracked.has(id)) {
        tracked.set(id, now());
      }
    },

    returned(id: UserId): boolean {
      const leftAt = tracked.get(id);
      if (leftAt === undefined) {
        return false;
      }
      tracked.delete(id);
      return now() - leftAt < GRACE_MS;
    },

    expired(): UserId[] {
      const currentTime = now();
      const expiredIds: UserId[] = [];
      for (const [id, leftAt] of tracked.entries()) {
        if (currentTime - leftAt >= GRACE_MS) {
          expiredIds.push(id);
        }
      }
      for (const id of expiredIds) {
        tracked.delete(id);
      }
      return expiredIds;
    },

    pending(): UserId[] {
      return Array.from(tracked.keys());
    },
  };
}
