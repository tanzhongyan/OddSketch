import type { RequestPrizes } from "@repo/shared/contract";
import { MAX_SKIP_KEYS } from "../schemas/ad-bounties";

export type ModerationVerdict = "approved" | "pending" | "rejected";

export type PrizeCatalogueEntry = { id: string; name: string };

const PLACE_LABELS: Record<number, string> = { 1: "1st", 2: "2nd", 3: "3rd" };

function placeLabel(place: number): string {
  return PLACE_LABELS[place] ?? `${place}th`;
}

function pointsLabel(points: number): string {
  return points === 1 ? "1 point" : `${points} points`;
}

export function appendSkipKey(keys: readonly string[], key: string): string[] {
  const filtered = keys.filter((k) => k !== key);
  const next = [...filtered, key];
  return next.slice(-MAX_SKIP_KEYS);
}

export function castOutcome(errorCode: string | undefined): "next" | "error" {
  if (errorCode === undefined || errorCode === "CONFLICT") {
    return "next";
  }
  return "error";
}

export function slotSizeForRank(rank: number): "1x1" | "2x1" | "2x2" {
  if (rank === 1) return "2x2";
  if (rank === 2 || rank === 3) return "2x1";
  return "1x1";
}

/**
 * Turns a Request's prize list into plain-text display lines, naming cosmetics from the catalogue
 * and points as points.
 */
export function formatPrizes(
  prizes: RequestPrizes,
  catalogue: readonly PrizeCatalogueEntry[],
): string[] {
  const names = new Map(catalogue.map((item) => [item.id, item.name]));
  const lines: string[] = [];
  if (prizes.entryPoints > 0) {
    lines.push(`${pointsLabel(prizes.entryPoints)} for every approved drawing`);
  }
  const ordered = [...prizes.places].sort((a, b) => a.place - b.place);
  for (const entry of ordered) {
    const cosmeticName = names.get(entry.cosmeticId) ?? entry.cosmeticId;
    const bonus = entry.points !== null ? ` + ${pointsLabel(entry.points)}` : "";
    lines.push(`${placeLabel(entry.place)}: ${cosmeticName}${bonus}`);
  }
  return lines;
}
