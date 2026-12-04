import type { Metadata } from "next";
import { env } from "~/shared/config/env";
import { site } from "~/shared/config/site";

/** What a route says about itself; the builder adds everything else. */
export interface PageInput {
  /** Path from the site root, such as `/shop`. */
  path: string;
  /** Page title before the site name suffix; the home title stands alone. */
  title: string;
  description: string;
  /** Share image URL; leave it out to use the route's `opengraph-image`. */
  image?: string;
  /** Alt text for `image`; defaults to the page title. */
  imageAlt?: string;
  /** Path for `og:url` when a share link carries a result, such as `/daily?depth=187`. The canonical stays on `path`. */
  sharePath?: string;
  /** Defaults to true. A noindex page is also nofollow and has no canonical URL. */
  index?: boolean;
}

const OG_SIZE = { width: 1200, height: 630 } as const;

/** False on Vercel preview deployments, which search engines must never index. */
export function indexingAllowed(): boolean {
  return env.VERCEL_ENV !== "preview";
}

const NOINDEX = { index: false, follow: false } as const;

/** Absolute URL for a site path, matching the sitemap's form. */
export function absoluteUrl(path: string): string {
  return `${site.url}${path === "/" ? "" : path}`;
}

function fullTitle(input: Pick<PageInput, "path" | "title">): string {
  return input.path === "/" ? input.title : site.titleTemplate.replace("%s", input.title);
}

/** Next metadata for one page: title, description, canonical, Open Graph, Twitter and robots. */
export function pageMetadata(input: PageInput): Metadata {
  const index = (input.index ?? true) && indexingAllowed();
  const url = absoluteUrl(input.path);
  const title = fullTitle(input);
  const images = input.image
    ? [{ url: input.image, ...OG_SIZE, alt: input.imageAlt ?? title }]
    : undefined;
  return {
    title: { absolute: title },
    description: input.description,
    ...(index ? { alternates: { canonical: url } } : {}),
    openGraph: {
      type: "website",
      url: input.sharePath ? absoluteUrl(input.sharePath) : url,
      title,
      description: input.description,
      siteName: site.name,
      locale: site.locale,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: input.description,
      ...(images ? { images } : {}),
    },
    robots: index ? { index: true, follow: true } : NOINDEX,
  };
}

/** Defaults for the root layout; every page overrides them through `pageMetadata`. */
export function rootMetadata(): Metadata {
  return {
    metadataBase: new URL(site.url),
    title: { default: site.name, template: site.titleTemplate },
    description: site.description,
    openGraph: {
      type: "website",
      url: site.url,
      title: site.name,
      description: site.description,
      siteName: site.name,
      locale: site.locale,
    },
    twitter: { card: "summary_large_image", title: site.name, description: site.description },
    ...(env.GOOGLE_SITE_VERIFICATION
      ? { verification: { google: env.GOOGLE_SITE_VERIFICATION } }
      : {}),
    ...(indexingAllowed() ? {} : { robots: NOINDEX }),
  };
}
