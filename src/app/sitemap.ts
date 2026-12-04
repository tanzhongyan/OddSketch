import type { MetadataRoute } from "next";
import { site } from "~/shared/config/site";
import { absoluteUrl } from "~/shared/seo/metadata";
import { seoRoutes } from "~/shared/seo/routes";

/** Every indexable route from the SEO registry; private and per-player routes stay out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return seoRoutes
    .filter((route) => route.index)
    .map((route) => ({
      url: absoluteUrl(route.path),
      lastModified: new Date(site.legal.effectiveDate),
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    }));
}
