/** Home copy. It never uses the words ad, ads, advert, sponsor, brand or bounty (decision S58). */
export const HOME_COPY = {
  daily: {
    title: "Daily Dig",
    line: "Seven rounds, one dig. Go deeper than yesterday.",
    action: "Dig today",
    href: "/daily",
  },
  multiplayer: {
    title: "Ghost Rooms",
    line: "Pass the doodle before the fuse pops.",
    action: "Find a room",
    href: "/rooms",
  },
  draw: {
    title: "Doodle Requests",
    line: "Draw what a Request asks for, then vote.",
    action: "See Requests",
    href: "/board",
  },
} as const;

/** The Daily card line: the streak when there is one, else the ready line. */
export function dailyLine(streak: number | null | undefined): string {
  if (streak && streak > 0) {
    return `${streak}-day streak. ${HOME_COPY.daily.line}`;
  }
  return `Today's run is ready. ${HOME_COPY.daily.line}`;
}

export const BANNED_WORDS = /\b(ads?|advert\w*|sponsors?|sponsored|brands?|bount(?:y|ies))\b/i;
