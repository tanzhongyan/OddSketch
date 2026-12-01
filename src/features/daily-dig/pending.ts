import { isSubmittableDate } from "./schedule";
import { type SubmitInput, submitInputSchema } from "./schemas/daily";

export const PENDING_KEY = "oddsketch.daily.pending";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function readRawList(store: KeyValueStore): unknown[] | null {
  let raw: string | null;
  try {
    raw = store.getItem(PENDING_KEY);
  } catch {
    return null;
  }
  if (raw === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      clearPending(store);
      return [];
    }
    return parsed;
  } catch {
    clearPending(store);
    return [];
  }
}

function writeList(store: KeyValueStore, entries: readonly SubmitInput[]): boolean {
  try {
    if (entries.length === 0) {
      store.removeItem(PENDING_KEY);
    } else {
      store.setItem(PENDING_KEY, JSON.stringify(entries));
    }
    return true;
  } catch {
    return false;
  }
}

export function savePending(store: KeyValueStore, entry: SubmitInput): boolean {
  const existing = readRawList(store) ?? [];
  const validExisting: SubmitInput[] = [];
  for (const item of existing) {
    const parsed = submitInputSchema.safeParse(item);
    if (parsed.success && !(parsed.data.date === entry.date && parsed.data.round === entry.round)) {
      validExisting.push(parsed.data);
    }
  }
  validExisting.push(entry);
  return writeList(store, validExisting);
}

export function loadPending(store: KeyValueStore, now: Date): SubmitInput[] {
  const rawList = readRawList(store);
  if (rawList === null) {
    return [];
  }
  const kept: SubmitInput[] = [];
  for (const item of rawList) {
    const parsed = submitInputSchema.safeParse(item);
    if (parsed.success && isSubmittableDate(parsed.data.date, now)) {
      kept.push(parsed.data);
    }
  }
  if (kept.length !== rawList.length) {
    writeList(store, kept);
  }
  return kept.sort((a, b) => (a.date === b.date ? a.round - b.round : a.date < b.date ? -1 : 1));
}

export function removePending(store: KeyValueStore, entry: { date: string; round: number }): void {
  const rawList = readRawList(store);
  if (rawList === null || rawList.length === 0) {
    return;
  }
  const kept: SubmitInput[] = [];
  for (const item of rawList) {
    const parsed = submitInputSchema.safeParse(item);
    if (parsed.success && !(parsed.data.date === entry.date && parsed.data.round === entry.round)) {
      kept.push(parsed.data);
    }
  }
  writeList(store, kept);
}

export function clearPending(store: KeyValueStore): void {
  try {
    store.removeItem(PENDING_KEY);
  } catch {
    // Ignore store errors
  }
}
