/**
 * Site config: the single source for metadata, titles, navigation and legal
 * pages. Every brand slot carries a TEMPLATE-BRAND marker; `make brand-check`
 * reports them and verifies the wiring into `src/app/layout.tsx`.
 */

import { env } from "~/shared/config/env";

const LOCAL_SITE_URL = "http://localhost:3000";

/** The app's origin: the explicit site URL, else the Vercel production host, else localhost. */
export function resolveSiteUrl(input: { siteUrl?: string; vercelHost?: string }): string {
  if (input.siteUrl) return new URL(input.siteUrl).origin;
  if (input.vercelHost) return new URL(`https://${input.vercelHost}`).origin;
  return LOCAL_SITE_URL;
}

/** Contact addresses for legal and refund copy; falls back to support@oddsketch.io. */
export function resolveContactEmails(input: { contactEmail?: string }): {
  contactEmail: string;
  supportEmail: string;
} {
  const address = input.contactEmail || "support@oddsketch.io";
  return { contactEmail: address, supportEmail: address };
}

const siteUrl = resolveSiteUrl({
  siteUrl: env.NEXT_PUBLIC_SITE_URL,
  vercelHost: env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
});
const company = "The OddSketch team";
const { contactEmail, supportEmail } = resolveContactEmails({
  contactEmail: env.NEXT_PUBLIC_CONTACT_EMAIL,
});

export interface NavLink {
  label: string;
  href: string;
}

/** A main tab: `key` picks its icon and underline colour, `short` is the phone tab bar label. */
export interface PrimaryNavLink extends NavLink {
  key: "daily" | "draw" | "multiplayer" | "shop" | "profile";
  short: string;
}

export interface LegalSection {
  heading: string;
  body: string[];
}

export const site = {
  // TEMPLATE-BRAND(name): replace with your product name.
  name: "OddSketch",
  // TEMPLATE-BRAND(tagline): one line under the name on the landing page.
  tagline: "Doodle it. An AI names your drawing. The rarer the answer, the deeper you dig.",
  // TEMPLATE-BRAND(description): the meta description for every public page.
  description:
    "OddSketch is a doodle game: a daily dig, ghost rooms with friends and Doodle Requests.",
  // TEMPLATE-BRAND(url): the canonical production URL, without a trailing slash.
  url: siteUrl,
  /** The site URL's host, printed on share text and the share card. */
  host: new URL(siteUrl).host,
  locale: "en_SG",
  /** Next.js metadata title template; page titles pass through this. */
  titleTemplate: "%s · OddSketch",
  nav: {
    primary: [
      { key: "daily", label: "Daily", short: "Daily", href: "/daily" },
      { key: "draw", label: "Draw", short: "Draw", href: "/board" },
      { key: "multiplayer", label: "Multiplayer", short: "Multi", href: "/rooms" },
      { key: "shop", label: "Shop", short: "Shop", href: "/shop" },
      { key: "profile", label: "Profile", short: "Profile", href: "/profile" },
    ] satisfies PrimaryNavLink[],
    footer: [
      { label: "How to play", href: "/how-to-play" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Refunds", href: "/refund" },
    ] satisfies NavLink[],
  },
  legal: {
    // TEMPLATE-BRAND(legal): the registered company behind the product.
    company,
    // TEMPLATE-BRAND(contact): the address users write to about their data.
    contactEmail,
    supportEmail,
    effectiveDate: "2026-12-04",
    privacy: [
      {
        heading: "What we collect",
        body: [
          "A guest id for your device. If you sign in: your name, email address and profile picture from Google. Your handle, cosmetics, points, daily results, Request drawings, votes and feedback notes.",
          "Partner applications: when a brand applies on the partner page, we keep the brand name, contact name, work email, website, idea and timing. We use them only to reply and set up the Request, and only staff can read them. We delete declined and archived applications 180 days after their last change.",
        ],
      },
      {
        heading: "What we do not keep",
        body: [
          "Room drawings and room chat are not stored after a match. We never see your card details.",
        ],
      },
      {
        heading: "Why",
        body: [
          "To run your account, show scores and the billboard, keep the game fair and learn what to fix.",
        ],
      },
      {
        heading: "Google sign-in",
        body: [
          "Sign in with Google shares your name, email address and profile picture. We use them only to run your account, and we never sell or share them.",
        ],
      },
      {
        heading: "Who helps us",
        body: [
          "Hosting, the database and sign-in, the room servers, usage counts, error reports, payments, and an image safety check on Request drawings and pictures. Each service sees only what its job needs.",
        ],
      },
      {
        heading: "Analytics",
        body: [
          "We count page views and a short list of game events with an anonymous id. We use no advertising trackers.",
        ],
      },
      {
        heading: "How long",
        body: [
          "Daily drawings, room results and votes for 30 days. Request drawings for 90 days, unless they are pinned to the billboard. Your account until you ask us to delete it. Payment records as long as tax law requires.",
        ],
      },
      {
        heading: "Your choices",
        body: [
          `Write to ${contactEmail} for a copy of your data or to delete your account. We reply within 30 days.`,
        ],
      },
    ] satisfies LegalSection[],
    terms: [
      {
        heading: "The game",
        body: [
          `OddSketch is a free doodle game run by ${company}. You can play as a guest, or sign in with Google to keep your progress.`,
        ],
      },
      {
        heading: "Your drawings",
        body: [
          "You keep the rights to what you draw. When you send a drawing to a Doodle Request, you let us show it in the game and in posts about the game.",
        ],
      },
      {
        heading: "Fair play",
        body: [
          "Do not draw or write anything hateful, sexual or violent. Do not cheat, spam or attack the service. We remove drawings that break these rules and may block accounts that keep breaking them.",
        ],
      },
      {
        heading: "Points and cosmetics",
        body: [
          "Points come from playing. You redeem them for power-ups and cosmetics in the game. Points and cosmetics have no cash value, are never sold on their own and never turn into money. There are no real prizes.",
        ],
      },
      {
        heading: "Sponsor purchases",
        body: [
          "A sponsor purchase is a one-off payment that gives an exclusive cosmetic and bonus points. Nothing renews. Our payment provider takes the payment and sends your receipt.",
        ],
      },
      {
        heading: "Age",
        body: [
          "You need to be 13 or older to play. If you are under 18, a parent or guardian must agree before you make a sponsor purchase.",
        ],
      },
      {
        heading: "Changes",
        body: [
          "The game may change or stop at any time. When these terms change, we update this page and its date.",
        ],
      },
    ] satisfies LegalSection[],
    refund: [
      {
        heading: "One-off",
        body: ["Sponsor purchases are one-off payments. Nothing renews."],
      },
      {
        heading: "How",
        body: [
          `To ask for a refund, write to ${supportEmail} within 14 days of the purchase. The payment provider returns the money the way you paid.`,
        ],
      },
      {
        heading: "What it removes",
        body: [
          "A refund removes the supporter item and the bonus points from that purchase that you have not spent yet.",
        ],
      },
      {
        heading: "Points",
        body: [
          "Points and anything bought with points cannot be refunded, because they have no cash value.",
        ],
      },
    ] satisfies LegalSection[],
  },
  // TEMPLATE-BRAND(owner): the owner addresses for transactional alerts and support.
  ownerEmails: ["zhongyan@oddsketch.io", "weishen@oddsketch.io"],
};

export type Site = typeof site;
