import { beforeEach, describe, expect, it } from "vitest";
import { clearPending, type KeyValueStore, loadPending, PENDING_KEY, savePending } from "./pending";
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
  const sampleEntry: SubmitInput = {
    date: "2026-12-01",
    drawing: [],
    label: "cat",
    confidence: 0.9,
  };

  beforeEach(() => {
    store = new StubStore();
  });

  it("save then load returns the entry", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(savePending(store, sampleEntry)).toBe(true);
    expect(loadPending(store, now)).toEqual(sampleEntry);
  });

  it("load of an empty store is null", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(loadPending(store, now)).toBeNull();
  });

  it("load removes and ignores an entry for a date the server would refuse (yesterday at 02:00:00 UTC)", () => {
    savePending(store, sampleEntry);
    const now = new Date("2026-12-02T02:00:00Z");
    expect(loadPending(store, now)).toBeNull();
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("load keeps yesterday's entry at 01:59:59 UTC", () => {
    savePending(store, sampleEntry);
    const now = new Date("2026-12-02T01:59:59.000Z");
    expect(loadPending(store, now)).toEqual(sampleEntry);
    expect(store.getItem(PENDING_KEY)).not.toBeNull();
  });

  it("load removes corrupted JSON", () => {
    store.setItem(PENDING_KEY, "{not json");
    const now = new Date("2026-12-01T12:00:00Z");
    expect(loadPending(store, now)).toBeNull();
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("load removes a wrong-shape entry (label too long, confidence 2, no drawing)", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    store.setItem(
      PENDING_KEY,
      JSON.stringify({
        date: "2026-12-01",
        label: "x".repeat(65),
        confidence: 2,
      }),
    );
    expect(loadPending(store, now)).toBeNull();
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("clearPending removes the key", () => {
    savePending(store, sampleEntry);
    expect(store.getItem(PENDING_KEY)).not.toBeNull();
    clearPending(store);
    expect(store.getItem(PENDING_KEY)).toBeNull();
  });

  it("savePending returns false and does not throw when setItem throws", () => {
    store.throwOnSet = true;
    expect(savePending(store, sampleEntry)).toBe(false);
  });

  it("load does not throw when getItem throws", () => {
    store.throwOnGet = true;
    const now = new Date("2026-12-01T12:00:00Z");
    expect(loadPending(store, now)).toBeNull();
  });
});
