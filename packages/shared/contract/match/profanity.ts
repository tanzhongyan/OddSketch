/** Words the room chat masks. Leetspeak variants of a, b, e, i, l, o, s and t also match. */
const WORDS = [
  "anal",
  "anus",
  "arse",
  "ass",
  "asshole",
  "bastard",
  "bitch",
  "blowjob",
  "bollocks",
  "boner",
  "bullshit",
  "clit",
  "cock",
  "crap",
  "cunt",
  "dick",
  "dildo",
  "fag",
  "faggot",
  "fuck",
  "fucker",
  "fucking",
  "motherfucker",
  "nigger",
  "nigga",
  "penis",
  "piss",
  "prick",
  "pussy",
  "shit",
  "slut",
  "tit",
  "twat",
  "vagina",
  "wank",
  "wanker",
  "whore",
] as const;

const LEET: Record<string, string> = {
  a: "[a4]",
  b: "[b8]",
  e: "[e3]",
  i: "[i1]",
  l: "[l1]",
  o: "[o0]",
  s: "[s5]",
  t: "[t7]",
};

const pattern = [...WORDS]
  .sort((a, b) => b.length - a.length)
  .map((word) => [...word].map((c) => LEET[c] ?? c).join(""))
  .join("|");
const WORD_REGEX = new RegExp(`\\b(?:${pattern})\\b`, "gi");

/** The chat line with every listed word replaced by asterisks of the same length. */
export function filterText(text: string): string {
  return text.replace(WORD_REGEX, (match) => "*".repeat(match.length));
}
