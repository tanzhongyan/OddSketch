import { LAYERS, layerOf, MAX_TOTAL_METRES } from "./layers";

/** The query parameter that carries a shared run's total depth in metres. */
export const SHARED_DEPTH_PARAM = "depth";

/** What a shared Daily link may show: the depth and its layer, nothing about the player. */
export interface SharedDailyResult {
  metres: number;
  layerName: string;
  /** 0 for the top layer. */
  layerIndex: number;
}

/** The Daily link for a run's total depth, so its preview shows the result. */
export function dailyShareUrl(totalMetres: number): string {
  const metres = Math.min(MAX_TOTAL_METRES, Math.max(0, Math.trunc(totalMetres)));
  return `/daily?${SHARED_DEPTH_PARAM}=${metres}`;
}

/**
 * The shared depth from a query value: whole metres as digits only, clamped to the deepest
 * possible run. Anything else, including a repeated parameter, is no result.
 */
export function parseSharedDepth(raw: unknown): SharedDailyResult | null {
  if (typeof raw !== "string" || !/^\d{1,4}$/.test(raw)) return null;
  const metres = Math.min(MAX_TOTAL_METRES, Number(raw));
  const id = layerOf(metres);
  const layerIndex = LAYERS.findIndex((layer) => layer.id === id);
  const layer = LAYERS[layerIndex];
  return layer ? { metres, layerName: layer.name, layerIndex } : null;
}
