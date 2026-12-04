import { site } from "~/shared/config/site";

export interface FaqItem {
  question: string;
  answer: string;
}

/** The FAQ: the one source for the How to play page, its FAQPage JSON-LD and llms-full.txt. */
export const faqItems: FaqItem[] = [
  {
    question: `What is ${site.name}?`,
    answer: `${site.name} is a doodle game you play in your browser. You draw on a small pixel canvas, a tiny AI names your drawing, and the rarer its answer, the deeper you dig. There is nothing to install.`,
  },
  {
    question: `Is ${site.name} free?`,
    answer:
      "Yes. Every mode is free to play, as a guest or signed in with Google. Points come only from playing, and you spend them on power-ups and cosmetics. A sponsor purchase is an optional one-off payment for an exclusive cosmetic, and nothing renews.",
  },
  {
    question: "How does the Daily Dig work?",
    answer:
      "Everyone gets the same seven themes each day, and the day resets at 00:00 UTC. Each round gives you 30 seconds to draw. The AI names your drawing, and an answer that fits the theme digs deeper the rarer it is. You get one ranked run a day.",
  },
  {
    question: "How do Ghost Rooms work?",
    answer:
      "Ghost Rooms are live matches for 2 to 8 players. Share the four-letter room code to invite friends. A ghost passes from player to player, and whoever holds it draws before their fuse burns out. Each answer works once a match, a burnt fuse costs a heart, and the last player with hearts wins.",
  },
  {
    question: "What are Doodle Requests?",
    answer:
      "A Doodle Request asks everyone to draw one thing in 30 seconds. Players then vote between two drawings at a time, earn points for voting, and the favourite drawings go on the billboard.",
  },
  {
    question: "Is my drawing stored?",
    answer: `Room drawings and room chat are not stored after a match. Daily drawings and room results are kept for 30 days, and Request drawings for 90 days unless they are pinned to the billboard. Write to ${site.legal.contactEmail} for a copy of your data or to delete your account.`,
  },
];
