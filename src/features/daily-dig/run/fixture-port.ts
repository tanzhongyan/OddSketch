import { seededRandom } from "@repo/shared/contract";
import type { KeyValueStore } from "../pending";
import { addDays, dayNumber, nextPromptAt, promptForDate, utcDate } from "../schedule";
import {
  layerOf,
  MAX_TOTAL_METRES,
  ROUNDS_PER_RUN,
  type RunDistribution,
  type RunResult,
  type RunSubmitInput,
  type RunSummary,
  type RunToday,
  TIER_METRES,
  TIERS,
  type Tier,
} from "./model";
import { memoryStore } from "./pending-queue";
import type { DailyRunPort } from "./port";

const FIXTURE_STORE_KEY = "oddsketch.daily.fixture";

/** Fixture themes: the next seven scheduled prompts, one per round. */
export function fixtureToday(date: string, rounds: RunResult[] = []): RunToday {
  const themes = Array.from({ length: ROUNDS_PER_RUN }, (_, i) => {
    const prompt = promptForDate(addDays(date, i));
    return {
      round: i + 1,
      themeId: prompt.themeId,
      prompt: prompt.prompt,
      classes: prompt.classes,
    };
  });
  return {
    date,
    // Before the launch date the schedule counts negative; show day 1.
    dayNumber: Math.max(1, dayNumber(date)),
    themes,
    challenge: promptForDate(date).challenge,
    nextPromptAt: nextPromptAt(new Date(`${date}T00:00:00Z`)).toISOString(),
    rounds,
  };
}

/** Stand-in for the fixed tier per class: spread a theme's classes over the six tiers. */
function fixtureTierOf(classes: readonly string[], label: string): Tier | null {
  const index = classes.indexOf(label);
  return index < 0 ? null : (TIERS[index % TIERS.length] as Tier);
}

interface Stored {
  date: string;
  rounds: { result: RunResult; drawing: RunSubmitInput["drawing"] }[];
}

class FixtureError extends Error {
  readonly data: { code: string };
  constructor(code: string, message: string) {
    super(message);
    this.data = { code };
  }
}

/**
 * An in-memory server for the seven-round run, persisted in `store` so a reload resumes the run.
 * It scores like the real one will: a label in the theme's list digs its tier's metres, anything
 * else digs nothing. Tiers here are a stand-in until the contract package ships the fixed data.
 */
export function createFixtureRunPort(
  options: { store?: KeyValueStore; now?: () => Date; latencyMs?: number } = {},
): DailyRunPort {
  const store = options.store ?? memoryStore();
  const now = options.now ?? (() => new Date());
  const latencyMs = options.latencyMs ?? 0;
  const wait = () => (latencyMs > 0 ? new Promise((r) => setTimeout(r, latencyMs)) : null);

  const load = (date: string): Stored => {
    try {
      const raw = store.getItem(FIXTURE_STORE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Stored) : null;
      if (parsed && parsed.date === date) return parsed;
    } catch {
      // fall through to a fresh day
    }
    return { date, rounds: [] };
  };
  const save = (stored: Stored) => {
    try {
      store.setItem(FIXTURE_STORE_KEY, JSON.stringify(stored));
    } catch {
      // a blocked store only loses the resume
    }
  };

  return {
    async today() {
      await wait();
      const date = utcDate(now());
      return fixtureToday(
        date,
        load(date).rounds.map((r) => r.result),
      );
    },

    async submit(input) {
      await wait();
      const stored = load(input.date);
      const existing = stored.rounds.find((r) => r.result.round === input.round);
      if (existing) return existing.result;
      if (input.round !== stored.rounds.length + 1 || input.round > ROUNDS_PER_RUN) {
        throw new FixtureError("BAD_REQUEST", "Round out of order");
      }
      const today = fixtureToday(input.date);
      const theme = today.themes[input.round - 1];
      const tier = input.label === null ? null : fixtureTierOf(theme?.classes ?? [], input.label);
      const metres = tier === null ? 0 : TIER_METRES[tier];
      const previous = stored.rounds.at(-1)?.result.totalMetres ?? 0;
      const totalMetres = Math.min(MAX_TOTAL_METRES, previous + metres);
      const result: RunResult = {
        date: input.date,
        dayNumber: today.dayNumber,
        round: input.round,
        valid: tier !== null,
        label: tier === null ? null : input.label,
        tier,
        metres,
        totalMetres,
        layer: layerOf(totalMetres).id,
        streak: 1,
        points: { depth: metres, streakBonus: 0 },
      };
      stored.rounds.push({ result, drawing: input.drawing });
      save(stored);
      return result;
    },

    async distribution({ date, round }) {
      await wait();
      const stored = load(date);
      const mine = stored.rounds.find((r) => r.result.round === round);
      if (!mine) throw new FixtureError("FORBIDDEN", "Submit the round first");
      const theme = fixtureToday(date).themes[round - 1];
      const rand = seededRandom(`${date}:${round}`);
      const counts = new Map<string, number>();
      for (const label of theme?.classes ?? []) counts.set(label, 1 + Math.floor(rand() * 60));
      if (mine.result.label)
        counts.set(mine.result.label, (counts.get(mine.result.label) ?? 0) + 1);
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const total = sorted.reduce((sum, [, c]) => sum + c, 0) + 7;
      const pct = (c: number) => Math.round((c / total) * 100);
      const top = sorted
        .slice(0, 8)
        .map(([label, count]) => ({ label, count, percent: pct(count) }));
      const otherCount = total - top.reduce((sum, t) => sum + t.count, 0);
      const out: RunDistribution = {
        date,
        round,
        themeId: theme?.themeId ?? "",
        total,
        top,
        other: { count: otherCount, percent: pct(otherCount) },
      };
      return out;
    },

    async summary({ date }) {
      await wait();
      const stored = load(date);
      if (stored.rounds.length < ROUNDS_PER_RUN) {
        throw new FixtureError("FORBIDDEN", "Finish all seven rounds first");
      }
      const last = stored.rounds.at(-1)?.result as RunResult;
      const out: RunSummary = {
        date,
        dayNumber: last.dayNumber,
        rounds: stored.rounds.map(({ result, drawing }) => ({
          round: result.round,
          drawing,
          label: result.label,
          tier: result.tier,
          metres: result.metres,
        })),
        totalMetres: last.totalMetres,
        layer: last.layer,
        streak: last.streak,
        beatPercent: last.totalMetres === 0 ? null : Math.min(99, Math.round(last.totalMetres / 4)),
      };
      return out;
    },
  };
}
