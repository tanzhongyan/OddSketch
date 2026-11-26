export const PROFANITY_WORDS = [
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

function charToPattern(c: string): string {
  switch (c) {
    case "a":
      return "[a4]";
    case "b":
      return "[b8]";
    case "e":
      return "[e3]";
    case "i":
      return "[i1]";
    case "l":
      return "[l1]";
    case "o":
      return "[o0]";
    case "s":
      return "[s5]";
    case "t":
      return "[t7]";
    default:
      return c;
  }
}

const sortedWords = [...PROFANITY_WORDS].sort((a, b) => b.length - a.length);
const patterns = sortedWords.map((word) => word.split("").map(charToPattern).join(""));
const PROFANITY_REGEX = new RegExp(`\\b(?:${patterns.join("|")})\\b`, "gi");

export function filterText(text: string): string {
  return text.replace(PROFANITY_REGEX, (match) => "*".repeat(match.length));
}

export function prepareChat(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return trimmed.slice(0, 140);
}
