export type CampaignStatus = "draft" | "live" | "voting" | "closed" | "pinned";

export const STATUS_ORDER: readonly CampaignStatus[] = [
  "draft",
  "live",
  "voting",
  "closed",
  "pinned",
];

export function canAdvance(from: CampaignStatus, to: CampaignStatus): boolean {
  return STATUS_ORDER[STATUS_ORDER.indexOf(from) + 1] === to;
}

// One step per call. A draft is published by an admin, never by the clock.
// The cut-offs are inclusive: now >= endsAt moves live to voting.
export function nextCampaignStatus(
  c: { status: CampaignStatus; endsAt: Date; votingEndsAt: Date },
  now: Date,
): CampaignStatus | null {
  if (c.status === "live" && now.getTime() >= c.endsAt.getTime()) return "voting";
  if (c.status === "voting" && now.getTime() >= c.votingEndsAt.getTime()) return "closed";
  return null;
}
