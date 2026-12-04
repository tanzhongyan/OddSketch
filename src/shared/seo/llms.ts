import { site } from "~/shared/config/site";
import { faqItems } from "./faq";
import { absoluteUrl } from "./metadata";
import { seoRoutes } from "./routes";

const SUMMARY = `${site.name} is a free doodle game in the browser. You draw on a pixel canvas, a small AI names the drawing, and rarer answers dig deeper.`;

const MODES = [
  "- Daily Dig: seven 30-second doodles a day, the same themes for everyone, one ranked run a day.",
  "- Ghost Rooms: live matches for 2 to 8 friends. Pass the ghost and draw before your fuse burns out.",
  "- Doodle Requests: draw one thing in 30 seconds, then vote on other players' drawings.",
];

const PRICING =
  "Every mode is free to play. Points come only from playing and buy power-ups and cosmetics; points are never sold. An optional one-off sponsor purchase gives an exclusive cosmetic and bonus points. Nothing renews.";

/** `/llms.txt`: what the game is, its modes, pricing and every indexable page. */
export function llmsText(): string {
  const pages = seoRoutes
    .filter((route) => route.index)
    .map((route) => `- [${route.title}](${absoluteUrl(route.path)}): ${route.description}`);
  return [
    `# ${site.name}`,
    "",
    `> ${SUMMARY}`,
    "",
    "## Game modes",
    "",
    ...MODES,
    "",
    "## Pricing",
    "",
    PRICING,
    "",
    "## Pages",
    "",
    ...pages,
    "",
  ].join("\n");
}

/** `/llms-full.txt`: the summary plus every FAQ answer. */
export function llmsFullText(): string {
  const faq = faqItems.flatMap((item) => [`### ${item.question}`, "", item.answer, ""]);
  return [llmsText(), "## FAQ", "", ...faq].join("\n");
}
