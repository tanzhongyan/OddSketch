export type NeighbourSwap = readonly [string, string];

/**
 * Stage c: applies team review swaps to a ranking. Only adjacent (neighbour) labels
 * may be swapped; any non-neighbour pair or unknown label throws.
 */
export function applyReview(ranking: readonly string[], swaps: readonly NeighbourSwap[]): string[] {
  const result = [...ranking];

  for (const [a, b] of swaps) {
    const idxA = result.indexOf(a);
    const idxB = result.indexOf(b);
    if (idxA === -1 || idxB === -1) {
      throw new Error(`Review swap references unknown class: [${a}, ${b}]`);
    }
    if (Math.abs(idxA - idxB) !== 1) {
      throw new Error(
        `Review swap [${a}, ${b}] is not a neighbour swap (positions ${idxA} and ${idxB})`,
      );
    }
    result[idxA] = b;
    result[idxB] = a;
  }

  return result;
}
