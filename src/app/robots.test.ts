import { describe, expect, it } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";

describe("robots and sitemap", () => {
  it("robots disallows /admin next to /api/", () => {
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules[0] : rules)?.disallow;
    expect(disallow).toEqual(expect.arrayContaining(["/api/", "/admin"]));
  });

  it("the sitemap lists no admin URL", async () => {
    const entries = await sitemap();
    expect(entries.some((entry) => new URL(entry.url).pathname.startsWith("/admin"))).toBe(false);
  });
});
