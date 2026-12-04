import type { MetadataRoute } from "next";
import { site } from "~/shared/config/site";

type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;

/** One route's search and share facts. Dynamic segments keep their folder name, e.g. `[code]`. */
export interface SeoRoute {
  path: string;
  /** Page title before the site name suffix. */
  title: string;
  description: string;
  index: boolean;
  /** Also covers every page below `path`, such as the admin tools. */
  tree?: boolean;
  changeFrequency?: ChangeFrequency;
  priority?: number;
  /** ISO date the page last changed, for pages that change on a known date such as legal copy. */
  modified?: string;
  /** Share card title when it should differ from `title`. */
  ogTitle?: string;
  /** Line under the title on the route's share card. */
  ogSubtitle?: string;
  /** Mode colour on the share card. */
  ogAccent?: "daily" | "multiplayer" | "draw";
}

/** Every route in `src/app`: the source for metadata, the sitemap, share cards and llms.txt. */
export const seoRoutes = [
  {
    path: "/",
    title: "OddSketch: draw a doodle, an AI names it",
    description:
      "A free doodle game. Draw in 30 seconds, an AI names your drawing, and the rarer its answer, the deeper you dig. Play the daily or with friends.",
    index: true,
    changeFrequency: "daily",
    priority: 1,
    ogTitle: "Doodle it. An AI names it.",
    ogSubtitle: "The rarer its answer, the deeper you dig. Free in your browser.",
  },
  {
    path: "/daily",
    title: "Daily Dig",
    description:
      "Seven 30-second doodles a day, the same themes for everyone. An AI names each drawing, and rarer answers dig deeper.",
    index: true,
    changeFrequency: "daily",
    priority: 0.9,
    ogSubtitle: "Seven doodles a day. How deep can you dig?",
    ogAccent: "daily",
  },
  {
    path: "/rooms",
    title: "Ghost Rooms",
    description:
      "Draw with friends before the fuse burns out. Pass the ghost, dodge used answers and be the last player with hearts left.",
    index: true,
    changeFrequency: "daily",
    priority: 0.8,
    ogSubtitle: "Draw with friends before the fuse burns out.",
    ogAccent: "multiplayer",
  },
  {
    path: "/board",
    title: "Doodle Requests",
    description:
      "Pick a Doodle Request, draw it in 30 seconds and vote on what other players drew. The favourite drawings go on the billboard.",
    index: true,
    changeFrequency: "daily",
    priority: 0.7,
    ogSubtitle: "Draw the Request. Vote on the best.",
    ogAccent: "draw",
  },
  {
    path: "/how-to-play",
    title: "How to play",
    description:
      "How OddSketch works: the Daily Dig, Ghost Rooms with friends, Doodle Requests, what is free, and what happens to your drawings.",
    index: true,
    changeFrequency: "monthly",
    priority: 0.7,
    ogSubtitle: "The daily, rooms and Requests in a minute.",
  },
  {
    path: "/shop",
    title: "Shop",
    description:
      "Spend the points you earn by playing on power-ups, characters, pens and frames. Points come from playing and are never sold.",
    index: true,
    changeFrequency: "weekly",
    priority: 0.5,
    ogSubtitle: "Power-ups, characters, pens and frames.",
  },
  {
    path: "/sponsor",
    title: "Sponsor",
    description:
      "Help keep the graveyard open. A one-off sponsor tier gives you an exclusive gold cosmetic and bonus points. Nothing renews.",
    index: true,
    changeFrequency: "monthly",
    priority: 0.4,
    ogSubtitle: "Keep the graveyard open. Get a gold cosmetic.",
  },
  {
    path: "/partner",
    title: "Partner with us",
    description:
      "Brands post a Doodle Request and players draw their logo, mascot or product. Players vote, and the winning drawings stay pinned on the board.",
    index: true,
    changeFrequency: "monthly",
    priority: 0.4,
    ogTitle: "Get players to draw your ad.",
    ogSubtitle: "Post a Doodle Request. Players draw it and vote.",
    ogAccent: "draw",
  },
  {
    path: "/privacy",
    modified: site.legal.effectiveDate,
    title: "Privacy",
    description:
      "How OddSketch collects, uses and deletes your data, which services help run the game, and how to ask for a copy or deletion.",
    index: true,
    changeFrequency: "yearly",
    priority: 0.2,
  },
  {
    path: "/terms",
    modified: site.legal.effectiveDate,
    title: "Terms",
    description:
      "The terms for playing OddSketch: your drawings, fair play, points and cosmetics, sponsor purchases, age limits and changes.",
    index: true,
    changeFrequency: "yearly",
    priority: 0.2,
  },
  {
    path: "/refund",
    modified: site.legal.effectiveDate,
    title: "Refunds",
    description:
      "The refund policy for OddSketch sponsor purchases: one-off payments, how to ask within 14 days, and what a refund removes.",
    index: true,
    changeFrequency: "yearly",
    priority: 0.2,
  },
  {
    path: "/profile",
    title: "Profile",
    description:
      "Your OddSketch points, daily streak, past daily runs, and the cosmetics you own and wear in rooms and on the billboard.",
    index: false,
  },
  {
    path: "/rooms/[code]",
    title: "Ghost Room",
    description:
      "You are invited to a Ghost Room on OddSketch. Join, draw before the fuse burns out, and keep your hearts to win.",
    index: false,
  },
  {
    path: "/board/[campaign]",
    title: "Doodle Request",
    description:
      "Read the Doodle Request, then draw it in 30 seconds or vote on the drawings other players made for it.",
    index: false,
  },
  {
    path: "/board/[campaign]/draw",
    title: "Draw a Request",
    description:
      "You get 30 seconds. Draw what the Doodle Request asks for, then send it in for other players to vote on.",
    index: false,
  },
  {
    path: "/board/[campaign]/vote",
    title: "Vote on drawings",
    description:
      "Two drawings, one pick. Choose the drawing you like more for this Doodle Request and earn points for voting.",
    index: false,
  },
  {
    path: "/account",
    title: "Account",
    description:
      "Manage your OddSketch account: choose a password, or ask for a new link if the one you have expired or was used.",
    index: false,
    tree: true,
  },
  {
    path: "/admin",
    title: "Admin",
    description:
      "Staff tools for OddSketch: Requests, daily themes, shop items, flags, payments, rooms, users and the audit log.",
    index: false,
    tree: true,
  },
  {
    path: "/dev",
    title: "Dev",
    description:
      "Developer spikes for OddSketch. These pages run only in local development and never in a production build.",
    index: false,
    tree: true,
  },
] as const satisfies readonly SeoRoute[];

export type SeoRoutePath = (typeof seoRoutes)[number]["path"];

/** The registry entry for a path; the type only accepts registered paths. */
export function routeOf(path: SeoRoutePath): SeoRoute {
  const route = seoRoutes.find((entry) => entry.path === path);
  if (!route) throw new Error(`No SEO route for ${path}`);
  return route;
}
