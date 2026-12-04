import { iconFiles } from "~/shared/brand/icon";
import { site } from "~/shared/config/site";
import type { FaqItem } from "./faq";
import { absoluteUrl } from "./metadata";

const CONTEXT = "https://schema.org";

/** schema.org `VideoGame` for the home page. */
export function videoGameLd() {
  return {
    "@context": CONTEXT,
    "@type": "VideoGame",
    name: site.name,
    description: site.tagline,
    url: site.url,
    image: absoluteUrl("/opengraph-image"),
    genre: ["Drawing", "Party", "Casual"],
    playMode: ["SinglePlayer", "MultiPlayer"],
    applicationCategory: "Game",
    gamePlatform: "Web browser",
    operatingSystem: "Any",
    inLanguage: "en",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    },
  };
}

/** Other names people search for; Google picks the site name from `name` first. */
const ALTERNATE_NAMES = ["Odd Sketch", "OddSketch doodle game"];

/** schema.org `WebSite` for the home page, so search results show the site name. */
export function websiteLd() {
  return {
    "@context": CONTEXT,
    "@type": "WebSite",
    name: site.name,
    alternateName: ALTERNATE_NAMES,
    url: `${site.url}/`,
    inLanguage: "en",
  };
}

/** schema.org `Organization` for the team behind the game. */
export function organizationLd() {
  return {
    "@context": CONTEXT,
    "@type": "Organization",
    name: site.name,
    url: site.url,
    logo: absoluteUrl(iconFiles.any512.url),
    email: site.legal.contactEmail,
  };
}

/** schema.org `FAQPage` with the same text as the visible FAQ. */
export function faqLd(items: readonly FaqItem[]) {
  return {
    "@context": CONTEXT,
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}

/** JSON for a script tag, with `<` escaped so no text can close the tag. */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Renders one JSON-LD block. */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: serializeJsonLd escapes every <
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
