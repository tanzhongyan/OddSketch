// T14 is on hold: replace the body of moderateAd when the owner decides moderation policy. Nothing else changes.

export type ModerationVerdict = "approved" | "pending" | "rejected";

// Ads with this many reports are hidden automatically (8.8).
export const REPORT_AUTO_HIDE_THRESHOLD = 3;

// Placeholder: every ad waits for an admin. No external moderation call (8.2, 8.9).
export async function moderateAd(_entry: {
  strokes: unknown;
  playerId: string;
  campaignId: string;
}): Promise<ModerationVerdict> {
  return "pending";
}
