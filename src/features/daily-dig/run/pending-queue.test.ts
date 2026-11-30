import { describe, expect, it } from "vitest";
import type { RunSubmitInput } from "./model";
import {
  loadPendingRounds,
  memoryStore,
  removePendingRound,
  savePendingRound,
} from "./pending-queue";

const NOW = new Date("2026-12-10T12:00:00Z");
const entry = (round: number, date = "2026-12-10"): RunSubmitInput => ({
  date,
  round,
  drawing: [],
  label: null,
  confidence: 0,
});

describe("pending rounds", () => {
  it("returns unsent rounds in round order, one per round", () => {
    const store = memoryStore();
    savePendingRound(store, entry(5));
    savePendingRound(store, entry(4));
    savePendingRound(store, entry(5));
    expect(loadPendingRounds(store, NOW).map((e) => e.round)).toEqual([4, 5]);
  });

  it("drops entries the server would refuse by date", () => {
    const store = memoryStore();
    savePendingRound(store, entry(1, "2026-12-01"));
    savePendingRound(store, entry(2));
    expect(loadPendingRounds(store, NOW).map((e) => e.round)).toEqual([2]);
    expect(loadPendingRounds(store, NOW)).toHaveLength(1);
  });

  it("removes one round and ignores a corrupt store", () => {
    const store = memoryStore();
    savePendingRound(store, entry(1));
    removePendingRound(store, "2026-12-10", 1);
    expect(loadPendingRounds(store, NOW)).toEqual([]);
    store.setItem("oddsketch.daily.run.pending", "{nope");
    expect(loadPendingRounds(store, NOW)).toEqual([]);
  });
});
