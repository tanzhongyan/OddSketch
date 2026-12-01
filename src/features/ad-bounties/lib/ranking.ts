import { conservativeScore } from "./ratings";

export type RankableEntry = {
  id: string;
  mu: number;
  sigma: number;
  duels: number;
  createdAt: Date;
};
type Place = { place: number; cosmeticId: string; points: number | null };

/**
 * Entries with at least `minDuels` counted duels, best conservative score first, then earlier
 * submit, then lower id. Ids compare with `<` so the order matches Postgres byte order for uuids.
 */
export function rankEntries<T extends RankableEntry>(entries: readonly T[], minDuels: number): T[] {
  return entries
    .filter((entry) => entry.duels >= minDuels)
    .sort(
      (a, b) =>
        conservativeScore(b) - conservativeScore(a) ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

/** Pins the top `slots` of the ranking and gives place n to the pinned entry ranked n. */
export function pickWinners<T extends RankableEntry>(
  ranked: readonly T[],
  slots: number,
  places: readonly Place[],
): { pinned: T[]; placed: ({ entry: T } & Place)[] } {
  const pinned = ranked.slice(0, slots);
  const placed = places.flatMap((place) => {
    const entry = pinned[place.place - 1];
    return entry === undefined ? [] : [{ entry, ...place }];
  });
  return { pinned, placed };
}
