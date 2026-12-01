import { type Label, type RoomSettings, roomEligible, type ThemeId } from "@repo/shared/contract";
import type { ThemeRef } from "../schemas/messages";

/** A catalogue theme as a room plays it: the class labels without tiers. */
export interface RoomTheme {
  id: string;
  prompt: string;
  classes: readonly string[];
}

export function toThemeRef(t: RoomTheme): ThemeRef {
  return {
    id: t.id,
    prompt: t.prompt,
    classes: [...t.classes],
  };
}

export function eligibleThemes(themes: readonly RoomTheme[], playerCount: number): RoomTheme[] {
  return themes.filter((t) => roomEligible(t, playerCount));
}

export function pickSeed(random: () => number = Math.random): number {
  return Math.floor(random() * 0x80000000) & 0x7fffffff;
}

function isThemeExhausted(theme: RoomTheme, tombstoneSet: ReadonlySet<Label>): boolean {
  return theme.classes.every((c) => tombstoneSet.has(c));
}

export function poolExhausted(
  eligible: readonly RoomTheme[],
  tombstones: readonly Label[],
): boolean {
  if (eligible.length === 0) {
    return true;
  }
  const tombstoneSet = new Set(tombstones);
  return eligible.every((theme) => isThemeExhausted(theme, tombstoneSet));
}

function hash(seed: number, turnNo: number): number {
  const a = (seed ^ Math.imul(turnNo, 2654435761)) >>> 0;
  let t = (a + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

export function pickTheme(args: {
  seed: number;
  turnNo: number;
  eligible: readonly RoomTheme[];
  previousId: ThemeId | null;
  tombstones: readonly Label[];
}): RoomTheme | null {
  const tombstoneSet = new Set(args.tombstones);
  const alive = args.eligible.filter((t) => !isThemeExhausted(t, tombstoneSet));
  if (alive.length === 0) {
    return null;
  }

  const notPrevious = alive.filter((t) => t.id !== args.previousId);
  const candidates = notPrevious.length > 0 ? notPrevious : alive;
  const index = hash(args.seed, args.turnNo) % candidates.length;
  return candidates[index] ?? null;
}

export function themeForTurn(args: {
  settings: RoomSettings;
  seed: number;
  turnNo: number;
  themes: readonly RoomTheme[];
  playerCount: number;
  previousId: ThemeId | null;
  tombstones: readonly Label[];
}): RoomTheme | null {
  const tombstoneSet = new Set(args.tombstones);
  const { category } = args.settings;
  if (category.mode === "fixed") {
    const fixed = args.themes.find((t) => t.id === category.themeId);
    if (fixed && !isThemeExhausted(fixed, tombstoneSet)) {
      return fixed;
    }
  }

  const eligible = eligibleThemes(args.themes, args.playerCount);
  return pickTheme({
    seed: args.seed,
    turnNo: args.turnNo,
    eligible,
    previousId: args.previousId,
    tombstones: args.tombstones,
  });
}
