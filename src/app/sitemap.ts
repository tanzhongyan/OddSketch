import type { MetadataRoute } from "next";
import { absoluteUrl } from "~/shared/seo/metadata";
import { type SeoRoute, seoRoutes } from "~/shared/seo/routes";

/** Every indexable route from the SEO registry; private and per-player routes stay out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return seoRoutes
    .filter((route) => route.index)
    .map((route: SeoRoute) => ({
      url: absoluteUrl(route.path),
      ...(route.modified ? { lastModified: new Date(route.modified) } : {}),
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    }));
}
