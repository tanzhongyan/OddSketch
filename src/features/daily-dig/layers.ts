import {
  type LAYER_IDS,
  MOONSTONE,
  ROUNDS_PER_RUN,
  TIER_METRES,
  type Tier,
} from "@repo/shared/contract";

export type LayerId = (typeof LAYER_IDS)[number];

export interface Layer {
  id: LayerId;
  name: string;
  fromMetres: number;
}

/** Nine layers in depth order. A total on a boundary belongs to the deeper layer. */
export const LAYERS: readonly Layer[] = [
  { id: "sunny-lawn", name: "Sunny Lawn", fromMetres: 0 },
  { id: "wormy-soil", name: "Wormy Soil", fromMetres: 10 },
  { id: "root-tangle", name: "Root Tangle", fromMetres: 40 },
  { id: "junk-drawer", name: "Junk Drawer", fromMetres: 80 },
  { id: "clay-cellar", name: "Clay Cellar", fromMetres: 130 },
  { id: "bone-attic", name: "Bone Attic", fromMetres: 190 },
  { id: "gem-pocket", name: "Gem Pocket", fromMetres: 250 },
  { id: "gold-vein", name: "Gold Vein", fromMetres: 310 },
  { id: "candy-core", name: "Candy Core", fromMetres: 400 },
];

/** Seven Moonstones: the deepest total a run can reach. */
export const MAX_TOTAL_METRES = ROUNDS_PER_RUN * TIER_METRES[MOONSTONE];
/** Where the Candy Core starts. */
export const CORE_METRES = 400;

/** The metres of one round: the fixed tier's depth, 0 for a fail round. */
export function roundDepth(tier: Tier | null): number {
  return tier === null ? 0 : TIER_METRES[tier];
}

/** The total of up to seven round depths. */
export function totalDepth(depths: readonly number[]): number {
  if (depths.length > ROUNDS_PER_RUN) {
    throw new RangeError(`A run has at most ${ROUNDS_PER_RUN} rounds`);
  }
  let total = 0;
  for (const depth of depths) {
    if (!Number.isInteger(depth) || depth < 0) throw new RangeError(`Bad depth ${depth}`);
    total += depth;
  }
  return total;
}

export function layerOf(totalMetres: number): LayerId {
  if (!Number.isInteger(totalMetres) || totalMetres < 0) {
    throw new RangeError(`Bad total ${totalMetres}`);
  }
  let found: LayerId = "sunny-lawn";
  for (const layer of LAYERS) if (layer.fromMetres <= totalMetres) found = layer.id;
  return found;
}

export function layerById(id: LayerId): Layer {
  return LAYERS.find((layer) => layer.id === id) as Layer;
}
