import { beforeEach, describe, expect, it } from "vitest";
import {
  clearPending,
  type KeyValueStore,
  loadPending,
  PENDING_KEY,
  removePending,
  savePending,
} from "./pending";
import type { SubmitInput } from "./schemas/daily";

class StubStore implements KeyValueStore {
  map = new Map<string, string>();
  throwOnSet = false;
  throwOnGet = false;

  getItem(key: string): string | null {
    if (this.throwOnGet) {
      throw new Error("storage failure");
    }
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnSet) {
      throw new Error("quota exceeded");
    }
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe("pending submit storage", () => {
  let store: StubStore;
  const entry = (over: Partial<SubmitInput> = {}): SubmitInput => ({
    date: "2026-12-01",
    round: 1,
    drawing: [],
    label: "cat",
    confidence: 0.9,
    ...over,
  });

  beforeEach(() => {
    store = new StubStore();
  });

  it("save then load returns the entry", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const e = entry();
    expect(savePending(store, e)).toBe(true);
    expect(loadPending(store, now)).toEqual([e]);
  });

  it("two rounds of one day load in round order, whatever the save order", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const r3 = entry({ round: 3, label: "dog" });
    const r1 = entry({ round: 1, label: "cat" });
    const r2 = entry({ round: 2, label: "owl" });
    savePending(store, r3);
    savePending(store, r1);
    savePending(store, r2);
    expect(loadPending(store, now)).toEqual([r1, r2, r3]);
  });

  it("saving the same date and round twice keeps one entry", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const first = entry({ round: 2, label: "cat" });
    const second = entry({ round: 2, label: "dog" });
    savePending(store, first);
    savePending(store, second);
    expect(loadPending(store, now)).toEqual([second]);
  });

  it("removePending removes only that round", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const r1 = entry({ round: 1 });
    const r2 = entry({ round: 2 });
    savePending(store, r1);
    savePending(store, r2);
    removePending(store, { date: "2026-12-01", round: 1 });
    expect(loadPending(store, now)).toEqual([r2]);
    removePending(store, { date: "2026-12-01", round: 2 });
    expect(loadPending(store, now)).toEqual([]);
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("load of an empty store is an empty list", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(loadPending(store, now)).toEqual([]);
  });

  it("load removes an entry for a date the server would refuse (yesterday at 02:00:00 UTC) and keeps the others", () => {
    const oldEntry = entry({ date: "2026-12-01", round: 1 });
    const todayEntry = entry({ date: "2026-12-02", round: 1 });
    savePending(store, oldEntry);
    savePending(store, todayEntry);
    const now = new Date("2026-12-02T02:00:00Z");
    expect(loadPending(store, now)).toEqual([todayEntry]);
    // Reload confirms oldEntry was pruned from storage
    expect(JSON.parse(store.getItem(PENDING_KEY) ?? "[]")).toEqual([todayEntry]);
  });

  it("load keeps yesterday's entry at 01:59:59 UTC", () => {
    const yEntry = entry({ date: "2026-12-01", round: 1 });
    savePending(store, yEntry);
    const now = new Date("2026-12-02T01:59:59.000Z");
    expect(loadPending(store, now)).toEqual([yEntry]);
    expect(store.getItem(PENDING_KEY)).not.toBeNull();
  });

  it("load removes corrupted JSON", () => {
    store.setItem(PENDING_KEY, "{not json");
    const now = new Date("2026-12-01T12:00:00Z");
    expect(loadPending(store, now)).toEqual([]);
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("load drops a wrong-shape entry (label too long, confidence 2, round 8, no drawing) and keeps a good one beside it", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const good = entry({ round: 2 });
    store.setItem(
      PENDING_KEY,
      JSON.stringify([
        { date: "2026-12-01", round: 1, drawing: [], label: "x".repeat(65), confidence: 0.5 },
        { date: "2026-12-01", round: 1, drawing: [], label: "cat", confidence: 2 },
        { date: "2026-12-01", round: 8, drawing: [], label: "cat", confidence: 0.5 },
        { date: "2026-12-01", round: 1, label: "cat", confidence: 0.5 },
        good,
      ]),
    );
    expect(loadPending(store, now)).toEqual([good]);
    expect(JSON.parse(store.getItem(PENDING_KEY) ?? "[]")).toEqual([good]);
  });

  it("clearPending removes the key", () => {
    savePending(store, entry());
    expect(store.getItem(PENDING_KEY)).not.toBeNull();
    clearPending(store);
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("savePending returns false and does not throw when setItem throws", () => {
    store.throwOnSet = true;
    expect(savePending(store, entry())).toBe(false);
  });

  it("load does not throw when getItem throws", () => {
    store.throwOnGet = true;
    const now = new Date("2026-12-01T12:00:00Z");
    expect(loadPending(store, now)).toEqual([]);
  });
});
