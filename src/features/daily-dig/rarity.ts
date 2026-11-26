export type StratumId = "lawn" | "topsoil" | "grave-row" | "catacombs" | "fossil" | "core" | "fog";

export interface Stratum {
  id: Exclude<StratumId, "fog">;
  name: string;
  shareAbove: number;
  shareUpTo: number;
  depthTop: number;
  depthBottom: number;
}

export const STRATA: readonly Stratum[] = [
  {
    id: "lawn",
    name: "Lawn",
    shareAbove: 30,
    shareUpTo: 100,
    depthTop: 0,
    depthBottom: 10,
  },
  {
    id: "topsoil",
    name: "Topsoil",
    shareAbove: 15,
    shareUpTo: 30,
    depthTop: 10,
    depthBottom: 50,
  },
  {
    id: "grave-row",
    name: "Grave row",
    shareAbove: 5,
    shareUpTo: 15,
    depthTop: 50,
    depthBottom: 150,
  },
  {
    id: "catacombs",
    name: "Catacombs",
    shareAbove: 2,
    shareUpTo: 5,
    depthTop: 150,
    depthBottom: 400,
  },
  {
    id: "fossil",
    name: "Fossil layer",
    shareAbove: 0.5,
    shareUpTo: 2,
    depthTop: 400,
    depthBottom: 900,
  },
  {
    id: "core",
    name: "Molten core",
    shareAbove: 0,
    shareUpTo: 0.5,
    depthTop: 900,
    depthBottom: 1000,
  },
] as const;

export const FOG = { stratum: "fog", depth: 0 } as const;

const STRATUM_NAMES: Record<StratumId, string> = {
  lawn: "Lawn",
  topsoil: "Topsoil",
  "grave-row": "Grave row",
  catacombs: "Catacombs",
  fossil: "Fossil layer",
  core: "Molten core",
  fog: "Lost in the fog",
};

/** Returns the display name for a stratum. */
export function stratumName(id: StratumId): string {
  return STRATUM_NAMES[id];
}

/**
 * Maps a valid submission's count and total to a stratum and depth in whole metres.
 * Uses integer comparisons and linear interpolation inside the stratum band.
 * Throws RangeError if count or total are not integers with 1 <= count <= total.
 */
export function rarityToDepth(
  count: number,
  total: number,
): { stratum: Exclude<StratumId, "fog">; depth: number } {
  if (!Number.isInteger(count) || !Number.isInteger(total) || count < 1 || count > total) {
    throw new RangeError(
      `Invalid count and total: count=${count}, total=${total}. Must be integers with 1 <= count <= total.`,
    );
  }

  for (const stratum of STRATA) {
    const b10 = Math.round(stratum.shareUpTo * 10);
    const a10 = Math.round(stratum.shareAbove * 10);
    if (count * 1000 <= b10 * total && count * 1000 > a10 * total) {
      const num = b10 * total - count * 1000;
      const den = (b10 - a10) * total;
      const depth = Math.round(
        stratum.depthTop + ((stratum.depthBottom - stratum.depthTop) * num) / den,
      );
      return { stratum: stratum.id, depth };
    }
  }

  throw new RangeError(`Unable to map rarity count=${count}, total=${total} to any stratum.`);
}
