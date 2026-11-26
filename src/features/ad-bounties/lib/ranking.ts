export type RankableAd = { id: string; elo: number; createdAt: Date };

// Ids compare with `<`, not localeCompare, so the order matches Postgres byte order for uuids.
export function rankAds<T extends RankableAd>(ads: readonly T[]): T[] {
  return [...ads].sort(
    (a, b) =>
      b.elo - a.elo ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

// A zero-vote ad is pinned only when there are fewer ads than slots (7.2).
// Otherwise a slot can stay empty.
export function pickPinned<T extends RankableAd & { votes: number }>(
  ads: readonly T[],
  slots: number,
): T[] {
  if (ads.length < slots) return [...ads];
  return rankAds(ads.filter((a) => a.votes >= 1)).slice(0, slots);
}
