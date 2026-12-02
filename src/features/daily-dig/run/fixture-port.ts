import {
  type PowerUpId,
  seededRandom,
  type Theme,
  themeById,
  themeLabels,
  tierOf,
} from "@repo/shared/contract";
import { layerOf, MAX_TOTAL_METRES } from "../layers";
import type { KeyValueStore } from "../pending";
import { scheduleForDate } from "../rotation";
import { dayNumber, nextPromptAt, utcDate } from "../schedule";
import { outcomeOf } from "../validity";
import {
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

/** Fixture today: the seven themes the rotation gives the date. */
export function fixtureToday(date: string, rounds: RunResult[] = []): RunToday {
  const day = scheduleForDate(date);
  const themes = day.slots.map((slot, i) => {
    const theme = themeById(slot.themeId) as Theme;
    return {
      round: i + 1,
      themeId: theme.id,
      prompt: theme.prompt,
      classes: themeLabels(theme),
    };
  });
  return {
    date,
    // Before the launch date the schedule counts negative; show day 1.
    dayNumber: Math.max(1, dayNumber(date)),
    themes,
    challenge: day.challenge,
    nextPromptAt: nextPromptAt(new Date(`${date}T00:00:00Z`)).toISOString(),
    rounds,
  };
}

interface Stored {
  date: string;
  rounds: {
    result: RunResult;
    drawing: RunSubmitInput["drawing"];
    /** The power-up used in the round, as the server reads it from its use records. */
    powerUp?: PowerUpId | null;
  }[];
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
 * else digs nothing.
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
      const fixed = input.label === null ? null : tierOf(theme?.themeId ?? "", input.label);
      const tier = fixed === null ? null : (TIERS[fixed - 1] as Tier);
      const metres = tier === null ? 0 : TIER_METRES[tier];
      const previous = stored.rounds.at(-1)?.result.totalMetres ?? 0;
      const totalMetres = Math.min(MAX_TOTAL_METRES, previous + metres);
      const result: RunResult = {
        date: input.date,
        dayNumber: today.dayNumber,
        round: input.round,
        valid: tier !== null,
        outcome: outcomeOf(input.label, theme?.classes ?? []),
        label: input.label,
        tier,
        metres,
        totalMetres,
        layer: layerOf(totalMetres),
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
        rounds: stored.rounds.map(({ result, drawing, powerUp }) => ({
          round: result.round,
          drawing,
          label: result.label,
          tier: result.tier,
          metres: result.metres,
          powerUp: powerUp ?? null,
        })),
        totalMetres: last.totalMetres,
        layer: last.layer,
        streak: last.streak,
        assisted: stored.rounds.some((r) => r.powerUp),
        beatPercent: last.totalMetres === 0 ? null : Math.min(99, Math.round(last.totalMetres / 4)),
      };
      return out;
    },
  };
}
