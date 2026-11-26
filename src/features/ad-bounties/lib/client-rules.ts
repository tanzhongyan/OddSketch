import { MAX_SKIP_KEYS } from "../schemas/ad-bounties";

export type ModerationVerdict = "approved" | "pending" | "rejected";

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
