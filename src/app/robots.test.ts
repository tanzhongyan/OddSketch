import { describe, expect, it } from "vitest";
import { site } from "~/shared/config/site";
import { seoRoutes } from "~/shared/seo/routes";
import robots from "./robots";
import sitemap from "./sitemap";

const rulesOf = () => {
  const rules = robots().rules;
  return Array.isArray(rules) ? rules : [rules];
};

describe("robots and sitemap", () => {
  it("robots disallows /admin next to /api/ for every agent", () => {
    for (const rule of rulesOf()) {
      expect(rule.disallow).toEqual(expect.arrayContaining(["/api/", "/admin"]));
    }
  });

  it.each(["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"])(
    "robots allows %s explicitly",
    (agent) => {
      const rule = rulesOf().find((r) => [r.userAgent].flat().includes(agent));
      expect(rule?.allow).toBe("/");
    },
  );

  it("the sitemap lists no admin URL", async () => {
    const entries = await sitemap();
    expect(entries.some((entry) => new URL(entry.url).pathname.startsWith("/admin"))).toBe(false);
  });

  it("the sitemap lists every indexable registry route with a frequency and priority", async () => {
    const entries = await sitemap();
    const indexable = seoRoutes.filter((route) => route.index);
    expect(entries.map((entry) => entry.url).sort()).toEqual(
      indexable.map((route) => `${site.url}${route.path === "/" ? "" : route.path}`).sort(),
    );
    for (const entry of entries) {
      expect(entry.changeFrequency).toBeDefined();
      expect(entry.priority).toBeGreaterThan(0);
    }
  });

  it("the sitemap dates only the legal pages, with their effective date", async () => {
    const dated = (await sitemap())
      .filter((entry) => entry.lastModified)
      .map((entry) => [new URL(entry.url).pathname, entry.lastModified]);
    const effective = new Date(site.legal.effectiveDate);
    expect(dated).toEqual([
      ["/privacy", effective],
      ["/terms", effective],
      ["/refund", effective],
    ]);
  });

  it("the sitemap lists the play routes that were missing", async () => {
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname);
    expect(paths).toEqual(
      expect.arrayContaining(["/daily", "/rooms", "/shop", "/sponsor", "/partner"]),
    );
  });
});
