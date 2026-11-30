import type { KeyValueStore } from "../pending";
import { isSubmittableDate } from "../schedule";
import type { RunSubmitInput } from "./model";

export const RUN_PENDING_KEY = "oddsketch.daily.run.pending";

function read(store: KeyValueStore): RunSubmitInput[] {
  try {
    const raw = store.getItem(RUN_PENDING_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RunSubmitInput[]) : [];
  } catch {
    return [];
  }
}

function write(store: KeyValueStore, entries: readonly RunSubmitInput[]): void {
  try {
    if (entries.length === 0) store.removeItem(RUN_PENDING_KEY);
    else store.setItem(RUN_PENDING_KEY, JSON.stringify(entries));
  } catch {
    // A full or blocked store only costs the offline retry.
  }
}

/** Keeps one entry per date and round. */
export function savePendingRound(store: KeyValueStore, entry: RunSubmitInput): void {
  const rest = read(store).filter((e) => !(e.date === entry.date && e.round === entry.round));
  write(store, [...rest, entry]);
}

export function removePendingRound(store: KeyValueStore, date: string, round: number): void {
  write(
    store,
    read(store).filter((e) => !(e.date === date && e.round === round)),
  );
}

/** Unsent rounds in round order; drops entries the server would refuse by date. */
export function loadPendingRounds(store: KeyValueStore, now: Date): RunSubmitInput[] {
  const all = read(store);
  const kept = all.filter(
    (e) =>
      typeof e.date === "string" &&
      Number.isInteger(e.round) &&
      e.round >= 1 &&
      isSubmittableDate(e.date, now),
  );
  if (kept.length !== all.length) write(store, kept);
  return [...kept].sort((a, b) =>
    a.date === b.date ? a.round - b.round : a.date < b.date ? -1 : 1,
  );
}

/** `localStorage` inside a try/catch, and an in-memory store when access throws. */
export function browserStore(): KeyValueStore {
  try {
    const ls = window.localStorage;
    ls.getItem("oddsketch.probe");
    return ls;
  } catch {
    return memoryStore();
  }
}

export function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}
