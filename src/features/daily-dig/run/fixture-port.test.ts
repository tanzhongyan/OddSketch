import { themeById, tierOf } from "@repo/shared/contract";
import { describe, expect, it, vi } from "vitest";
import { scheduleForDate } from "../rotation";
import { addDays } from "../schedule";
import { createFixtureRunPort, fixtureToday } from "./fixture-port";
import { memoryStore } from "./pending-queue";

const DATE = "2026-12-10";

describe("fixture run", () => {
  it("plays the seven themes the rotation gives today, in round order", () => {
    const today = fixtureToday(DATE);
    expect(today.themes.map((t) => t.themeId)).toEqual(
      scheduleForDate(DATE).slots.map((s) => s.themeId),
    );
    expect(today.themes.map((t) => t.round)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const theme of today.themes) {
      expect(theme.prompt).toBe(themeById(theme.themeId)?.prompt);
    }
  });

  it("shares no theme with the next date", () => {
    const ids = new Set(fixtureToday(DATE).themes.map((t) => t.themeId));
    expect(fixtureToday(addDays(DATE, 1)).themes.filter((t) => ids.has(t.themeId))).toEqual([]);
  });

  it("marks a challenge day", () => {
    expect(fixtureToday("2026-12-17").challenge).toBe(true);
  });

  it("digs the fixed tier of a listed label and nothing for an unlisted one", async () => {
    const port = createFixtureRunPort({
      store: memoryStore(),
      now: () => new Date(`${DATE}T12:00:00Z`),
    });
    const theme = fixtureToday(DATE).themes[0];
    const label = theme?.classes.at(-1) as string;
    const dug = await port.submit({ date: DATE, round: 1, drawing: [], label, confidence: 0.1 });
    expect(tierOf(theme?.themeId ?? "", label)).toBe(6);
    expect(dug).toMatchObject({ tier: "moonstone", metres: 70, valid: true });
    const miss = await port.submit({
      date: DATE,
      round: 2,
      drawing: [],
      label: "yoga",
      confidence: 1,
    });
    expect(miss).toMatchObject({
      label: "yoga",
      tier: null,
      metres: 0,
      valid: false,
      totalMetres: 70,
    });
  });
});

describe("fixture server rules", () => {
  const at = () => new Date(`${DATE}T12:00:00Z`);
  const KEY = "oddsketch.daily.fixture";
  const entry = (round: number, label: string | null = null) => ({
    date: DATE,
    round,
    drawing: [],
    label,
    confidence: 0.5,
  });
  const playAll = async (port: ReturnType<typeof createFixtureRunPort>) => {
    for (let round = 1; round <= 7; round++) await port.submit(entry(round));
  };

  it("counts a resubmitted round once and returns the stored result", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    const first = await port.submit(entry(1));
    const again = await port.submit(entry(1, "not_in_theme"));
    expect(again).toEqual(first);
    expect((await port.today()).rounds).toHaveLength(1);
  });

  it("refuses a round that is not the next one", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    await expect(port.submit(entry(2))).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
  });

  it("refuses an eighth round", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    await playAll(port);
    await expect(port.submit(entry(8))).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
  });

  it("refuses the distribution of a round not yet submitted", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    await expect(port.distribution({ date: DATE, round: 1 })).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
  });

  it("refuses the summary until all seven rounds are in", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    for (let round = 1; round <= 6; round++) await port.submit(entry(round));
    await expect(port.summary({ date: DATE })).rejects.toMatchObject({
      data: { code: "FORBIDDEN" },
    });
    await port.submit(entry(7));
    const summary = await port.summary({ date: DATE });
    expect(summary.rounds).toHaveLength(7);
  });

  it("gives a null beat-percent and no assist for a run that dug nothing", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    await playAll(port);
    const summary = await port.summary({ date: DATE });
    expect(summary).toMatchObject({ totalMetres: 0, beatPercent: null, assisted: false });
  });

  it("marks a run assisted when a stored round records a power-up", async () => {
    const store = memoryStore();
    const port = createFixtureRunPort({ store, now: at });
    await playAll(port);
    const stored = JSON.parse(store.getItem(KEY) ?? "{}");
    stored.rounds[2].powerUp = "peek";
    store.setItem(KEY, JSON.stringify(stored));
    const summary = await port.summary({ date: DATE });
    expect(summary.assisted).toBe(true);
    expect(summary.rounds[2]?.powerUp).toBe("peek");
    expect(summary.rounds[0]?.powerUp).toBeNull();
  });

  it("caps the beat-percent at 99 for a deep run", async () => {
    const store = memoryStore();
    const port = createFixtureRunPort({ store, now: at });
    await playAll(port);
    const stored = JSON.parse(store.getItem(KEY) ?? "{}");
    for (const r of stored.rounds) r.result.totalMetres = 490;
    store.setItem(KEY, JSON.stringify(stored));
    expect((await port.summary({ date: DATE })).beatPercent).toBe(99);
  });

  it("starts a fresh day when the stored data is damaged or belongs to another date", async () => {
    const store = memoryStore();
    store.setItem(KEY, "{broken");
    const port = createFixtureRunPort({ store, now: at });
    expect((await port.today()).rounds).toEqual([]);
    store.setItem(KEY, JSON.stringify({ date: "2020-01-01", rounds: [{}] }));
    expect((await port.today()).rounds).toEqual([]);
    await expect(port.submit(entry(1))).resolves.toMatchObject({ round: 1 });
  });

  it("still answers a submit when the store cannot save", async () => {
    const store = {
      getItem: () => null,
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {},
    };
    const port = createFixtureRunPort({ store, now: at });
    await expect(port.submit(entry(1))).resolves.toMatchObject({ round: 1, metres: 0 });
  });

  it("answers after the configured latency and not before", async () => {
    vi.useFakeTimers();
    try {
      const port = createFixtureRunPort({ store: memoryStore(), now: at, latencyMs: 50 });
      let done = false;
      const pending = port.today().then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(49);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      await pending;
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("splits the distribution into top rows and an other row that add up to the total", async () => {
    const port = createFixtureRunPort({ store: memoryStore(), now: at });
    const label = fixtureToday(DATE).themes[0]?.classes[0] ?? "";
    await port.submit(entry(1, label));
    const dist = await port.distribution({ date: DATE, round: 1 });
    const counted = dist.top.reduce((sum, row) => sum + row.count, 0) + dist.other.count;
    expect(counted).toBe(dist.total);
    const counts = dist.top.map((row) => row.count);
    expect([...counts].sort((a, b) => b - a)).toEqual(counts);
    expect(await port.distribution({ date: DATE, round: 1 })).toEqual(dist);
  });
});
