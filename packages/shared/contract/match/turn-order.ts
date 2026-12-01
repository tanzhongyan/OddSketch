/**
 * The next living player after `currentId` in the fixed turn order, or the first living player
 * when no turn has run yet. `wrapped` is true when the pass crossed the end of the order, which
 * completes a lap. Null when nobody is living.
 */
export function nextHolder(
  order: readonly string[],
  living: ReadonlySet<string>,
  currentId: string | null,
): { holderId: string; wrapped: boolean } | null {
  const start = currentId === null ? -1 : order.indexOf(currentId);
  for (let step = 1; step <= order.length; step++) {
    const index = start + step;
    const candidate = order[index % order.length];
    if (candidate !== undefined && living.has(candidate)) {
      return { holderId: candidate, wrapped: start >= 0 && index >= order.length };
    }
  }
  return null;
}
