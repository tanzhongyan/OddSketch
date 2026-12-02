import type { DoodleRequest } from "~/features/ad-bounties";
import type { HomeRequest } from "./copy";

function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function deadlineMs(request: DoodleRequest): number {
  const iso = request.status === "live" ? request.drawEndsAt : request.voteEndsAt;
  return Date.parse(iso);
}

/**
 * Picks the Featured_Request for the home Notice_Board:
 * 1. Drawing-phase (`live`) Request closing soonest (ties broken by id).
 * 2. Otherwise voting-phase (`voting`) Request closing soonest (ties broken by id).
 * 3. Otherwise `null`.
 */
export function featuredRequest(
  requests: readonly DoodleRequest[],
  now: Date,
): DoodleRequest | null {
  const nowMs = now.getTime();
  const drawing = requests
    .filter((r) => r.status === "live" && Date.parse(r.drawEndsAt) > nowMs)
    .sort((a, b) => deadlineMs(a) - deadlineMs(b) || compareId(a.id, b.id));
  if (drawing[0]) return drawing[0];

  const voting = requests
    .filter((r) => r.status === "voting" && Date.parse(r.voteEndsAt) > nowMs)
    .sort((a, b) => deadlineMs(a) - deadlineMs(b) || compareId(a.id, b.id));
  return voting[0] ?? null;
}

/** Formats time left until `endsAt` for the home board, e.g. "Drawing closes in 3d 6h". */
export function formatPhaseClosesIn(
  phase: "drawing" | "voting",
  endsAt: string,
  now: Date,
): string {
  const prefix = phase === "drawing" ? "Drawing closes in" : "Voting closes in";
  const ms = Math.max(0, Date.parse(endsAt) - now.getTime());
  if (Number.isNaN(ms) || ms <= 60_000) return `${prefix} under a minute`;
  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${prefix} ${days}d ${hours}h`;
  if (hours > 0) return `${prefix} ${hours}h ${minutes}m`;
  return `${prefix} ${minutes}m`;
}

/** Formats the prize line inside the Notice_Board pinned card (decision A32). */
export function formatNoticePrizeLine(prizes: HomeRequest["prizes"]): string {
  const unique = [...new Set(prizes.topThree.filter((name) => name.trim().length > 0))];
  const topLine =
    unique.length === 0
      ? "The top 3 win cosmetics."
      : unique.length === 1
        ? `The top 3 win the ${unique[0]} cosmetic.`
        : `The top 3 win cosmetics including ${unique.join(", ")}.`;
  return `Everyone who takes part earns ${prizes.entryPoints} points. ${topLine}`;
}

function titleCaseCosmetic(cosmeticId: string): string {
  return cosmeticId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Converts open `DoodleRequest` rows into the home `HomeRequest` view model. */
export function toHomeRequest(requests: readonly DoodleRequest[], now: Date): HomeRequest | null {
  const picked = featuredRequest(requests, now);
  if (!picked) return null;
  const nowMs = now.getTime();
  const openCount = requests.filter(
    (r) =>
      (r.status === "live" && Date.parse(r.drawEndsAt) > nowMs) ||
      (r.status === "voting" && Date.parse(r.voteEndsAt) > nowMs),
  ).length;

  const phase: "drawing" | "voting" = picked.status === "live" ? "drawing" : "voting";
  const topThree = picked.prizes.places
    .map((p) => (p.cosmeticId ? titleCaseCosmetic(p.cosmeticId) : null))
    .filter((name): name is string => name !== null);

  return {
    id: picked.id,
    requesterName: picked.requesterName ?? "OddSketch",
    description: picked.description,
    phase,
    endsAt: phase === "drawing" ? picked.drawEndsAt : picked.voteEndsAt,
    moreOpen: Math.max(0, openCount - 1),
    referenceImage: picked.referenceImage
      ? { url: picked.referenceImage.url, alt: picked.referenceImage.alt }
      : null,
    prizes: {
      entryPoints: picked.prizes.entryPoints,
      topThree: [...new Set(topThree)],
    },
    drawHref: `/board/${picked.id}/draw`,
    voteHref: `/board/${picked.id}/vote`,
  };
}
