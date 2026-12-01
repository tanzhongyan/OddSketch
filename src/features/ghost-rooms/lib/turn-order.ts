import type { UserId } from "@repo/shared/contract";

/**
 * Returns the next living player to hold the ghost in turn order.
 *
 * Scans forward from `currentId`'s position (wrapping).
 * `wrapped` is true when the scan crossed the end of `order` or landed on the first living player of `order`.
 *
 * Precondition: `living` is non-empty and a subset of `order`; `currentId` may no longer be living.
 */
export function nextHolder(
  order: readonly UserId[],
  living: ReadonlySet<UserId>,
  currentId: UserId,
): { holderId: UserId; wrapped: boolean } {
  const currentIndex = order.indexOf(currentId);
  if (currentIndex === -1) {
    throw new Error(`Current holder ${currentId} is not in turn order`);
  }

  const firstLiving = order.find((id) => living.has(id));
  if (firstLiving === undefined) {
    throw new Error("No living players found in turn order");
  }

  let crossed = false;
  for (let step = 1; step <= order.length; step++) {
    const nextIndex = currentIndex + step;
    if (nextIndex >= order.length) {
      crossed = true;
    }
    const candidate = order[nextIndex % order.length];
    if (candidate !== undefined && living.has(candidate)) {
      return {
        holderId: candidate,
        wrapped: crossed || candidate === firstLiving,
      };
    }
  }

  throw new Error("No living players found in turn order");
}
