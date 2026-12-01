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

const siteUrl = resolveSiteUrl({
  siteUrl: env.NEXT_PUBLIC_SITE_URL,
  vercelHost: env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
});
const siteHost = new URL(siteUrl).hostname;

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
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Refunds", href: "/refund" },
    ] satisfies NavLink[],
  },
  legal: {
    // TEMPLATE-BRAND(legal): the registered company behind the product.
    company: "The OddSketch team",
    // TEMPLATE-BRAND(contact): the address users write to about their data.
    contactEmail: `privacy@${siteHost}`,
    supportEmail: `support@${siteHost}`,
    effectiveDate: "2026-10-29",
    privacy: [
      {
        heading: "What we collect",
        body: [
          "We collect the account data you give us (name, email), the content you create, and service data we need to run the product (logs, error reports, usage counts).",
          "Analytics runs on PostHog with autocapture off; only the events in packages/shared/analytics.ts are recorded.",
        ],
      },
      {
        heading: "How we use it",
        body: [
          "We use your data to run your account, send transactional email, prevent abuse, and measure whether the product works.",
          "We disclose Google user data use here for OAuth verification: Sign in with Google shares your name, email address and profile picture so we can create your account. We do not share it with any other party.",
        ],
      },
      {
        heading: "Sub-processors",
        body: [
          "Hosting, database, email, analytics and error tracking run on third-party vendors. Each sees only the data its job needs.",
        ],
      },
      {
        heading: "Your rights",
        body: [
          "You can export your data as JSON and delete your account from Settings. Billing records stay for tax. Write to the contact address above for anything else.",
        ],
      },
    ] satisfies LegalSection[],
    terms: [
      {
        heading: "The service",
        body: [
          "We provide the product as-is and keep your data available under the backup policy in RUNBOOK.md.",
        ],
      },
      {
        heading: "Acceptable use",
        body: [
          "Do not abuse the service, probe other tenants, or send spam through it. We may suspend accounts that do.",
        ],
      },
    ] satisfies LegalSection[],
    refund: [
      {
        heading: "Refund policy",
        body: [
          "Subscriptions renew each billing period and can be cancelled in the billing portal; cancellation stops the next charge.",
          "We refund the current period when you write to support within 14 days of the charge.",
        ],
      },
    ] satisfies LegalSection[],
  },
  // TEMPLATE-BRAND(owner): the owner address for transactional alerts and support.
  ownerEmail: `owner@${siteHost}`,
};

export type Site = typeof site;
