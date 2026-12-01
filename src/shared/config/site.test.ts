import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { resolveSiteUrl, site } from "./site";

describe("resolveSiteUrl", () => {
  it("prefers NEXT_PUBLIC_SITE_URL and drops the trailing slash", () => {
    expect(resolveSiteUrl({ siteUrl: "https://a.example/", vercelHost: "b.example" })).toBe(
      "https://a.example",
    );
  });

  it("falls back to the Vercel production host over https", () => {
    expect(resolveSiteUrl({ vercelHost: "b.example" })).toBe("https://b.example");
  });

  it("falls back to localhost when neither is set", () => {
    expect(resolveSiteUrl({})).toBe("http://localhost:3000");
  });

  it("returns an origin with no trailing slash, and an explicit site URL always wins", () => {
    const host = fc.domain();
    fc.assert(
      fc.property(
        fc.option(
          fc.tuple(fc.constantFrom("http", "https"), host, fc.constantFrom("", "/", "//")),
          { nil: undefined },
        ),
        fc.option(host, { nil: undefined }),
        (explicit, vercelHost) => {
          const siteUrl = explicit ? `${explicit[0]}://${explicit[1]}${explicit[2]}` : undefined;
          const url = resolveSiteUrl({ siteUrl, vercelHost });
          expect(url.endsWith("/")).toBe(false);
          expect(new URL(url).origin).toBe(url);
          if (explicit) {
            expect(url).toBe(new URL(`${explicit[0]}://${explicit[1]}`).origin);
          }
        },
      ),
    );
  });
});

describe("site", () => {
  it("exposes the url and its host", () => {
    expect(site.host).toBe(new URL(site.url).host);
  });
});
