import { CLASS_MIN_RECOGNISED_RATE } from "@repo/shared/contract";

export interface DroppedClass {
  label: string;
  rate: number;
}

export interface FilterResult {
  kept: string[];
  dropped: DroppedClass[];
}

/**
 * Stage d filter: drops every class whose recognised share is strictly below `min`
 * (default `CLASS_MIN_RECOGNISED_RATE` = 0.8), preserving the input ranking order.
 */
export function filterClasses(
  ranking: readonly string[],
  rates: Readonly<Record<string, number>>,
  min: number = CLASS_MIN_RECOGNISED_RATE,
): FilterResult {
  const kept: string[] = [];
  const dropped: DroppedClass[] = [];

  for (const label of ranking) {
    const rate = rates[label];
    if (rate === undefined) {
      throw new Error(`Missing recognised rate for class "${label}"`);
    }
    if (rate < min) {
      dropped.push({ label, rate });
    } else {
      kept.push(label);
    }
  }

  return { kept, dropped };
}
