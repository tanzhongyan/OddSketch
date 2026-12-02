/** Number of votes that complete one voting session before showing the session-end card. */
export const VOTE_SESSION_SIZE = 10;

const RATING_ASK_KEY_PREFIX = "oddsketch-rating-asked:";

/** The localStorage key tracking the last UTC day a player was shown the rating ask. */
export function ratingAskKey(userId: string): string {
  return `${RATING_ASK_KEY_PREFIX}${userId}`;
}

/** The UTC calendar day of `now` as `YYYY-MM-DD`. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** True when the rating ask has not yet been shown on `now`'s UTC day. */
export function askDue(lastAsked: string | null, now: Date): boolean {
  return lastAsked !== utcDay(now);
}
