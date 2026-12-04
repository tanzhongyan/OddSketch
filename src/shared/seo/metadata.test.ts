import { afterEach, describe, expect, it, vi } from "vitest";
import { site } from "~/shared/config/site";
import { pageMetadata, rootMetadata } from "./metadata";
import { routeOf, seoRoutes } from "./routes";

const shop = { path: "/shop", title: "Shop", description: "x".repeat(80) };

function titleOf(metadata: ReturnType<typeof pageMetadata>): string {
  const title = metadata.title;
  if (title && typeof title === "object" && "absolute" in title) return title.absolute;
  throw new Error("pageMetadata must set an absolute title");
}

describe("pageMetadata", () => {
  it("sets the canonical URL from the site URL and the path", () => {
    expect(pageMetadata(shop).alternates?.canonical).toBe(`${site.url}/shop`);
    expect(pageMetadata({ ...shop, path: "/" }).alternates?.canonical).toBe(site.url);
  });

  it("writes a full Open Graph block", () => {
    expect(pageMetadata(shop).openGraph).toMatchObject({
      type: "website",
      url: `${site.url}/shop`,
      title: "Shop · OddSketch",
      description: shop.description,
      siteName: site.name,
      locale: site.locale,
    });
  });

  it("uses a large Twitter card with the same title and description", () => {
    expect(pageMetadata(shop).twitter).toMatchObject({
      card: "summary_large_image",
      title: "Shop · OddSketch",
      description: shop.description,
    });
  });

  it("passes an explicit image to Open Graph and Twitter at 1200x630", () => {
    const metadata = pageMetadata({ ...shop, image: "/card.png" });
    const image = { url: "/card.png", width: 1200, height: 630, alt: "Shop · OddSketch" };
    expect(metadata.openGraph?.images).toEqual([image]);
    expect(metadata.twitter?.images).toEqual([image]);
  });

  it("puts a shared result's path on og:url and its own alt on the image, keeping the canonical", () => {
    const metadata = pageMetadata({
      ...shop,
      image: "/card.png",
      imageAlt: "A result",
      sharePath: "/shop?depth=12",
    });
    expect(metadata.alternates?.canonical).toBe(`${site.url}/shop`);
    expect(metadata.openGraph?.url).toBe(`${site.url}/shop?depth=12`);
    expect(metadata.openGraph?.images).toEqual([
      { url: "/card.png", width: 1200, height: 630, alt: "A result" },
    ]);
  });

  it("indexes by default and drops the canonical when a page is noindex", () => {
    expect(pageMetadata(shop).robots).toEqual({ index: true, follow: true });
    const hidden = pageMetadata({ ...shop, index: false });
    expect(hidden.robots).toEqual({ index: false, follow: false });
    expect(hidden.alternates).toBeUndefined();
    expect(hidden.openGraph?.url).toBe(`${site.url}/shop`);
  });

  it("keeps the home title as given and suffixes every other title with the site name", () => {
    expect(titleOf(pageMetadata({ ...shop, path: "/", title: "OddSketch home" }))).toBe(
      "OddSketch home",
    );
    expect(titleOf(pageMetadata(shop))).toBe("Shop · OddSketch");
  });
});

describe("the route registry", () => {
  it.each(seoRoutes.map((route) => [route.path, route] as const))(
    "%s has a title of at most 60 characters and a 70 to 160 character description",
    (_path, route) => {
      expect(titleOf(pageMetadata(route)).length).toBeLessThanOrEqual(60);
      expect(route.description.length).toBeGreaterThanOrEqual(70);
      expect(route.description.length).toBeLessThanOrEqual(160);
    },
  );

  it.each(["/admin", "/account", "/dev", "/rooms/[code]", "/profile"] as const)(
    "%s is noindex",
    (path) => {
      expect(pageMetadata(routeOf(path)).robots).toEqual({ index: false, follow: false });
    },
  );

  it.each(["/", "/daily", "/rooms", "/shop", "/sponsor", "/how-to-play"] as const)(
    "%s is indexable",
    (path) => {
      expect(pageMetadata(routeOf(path)).robots).toEqual({ index: true, follow: true });
    },
  );

  it("lists each path once", () => {
    const paths = seoRoutes.map((route) => route.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("gives every indexable route a sitemap frequency and priority", () => {
    for (const route of seoRoutes.filter((r) => r.index)) {
      expect(route.changeFrequency, route.path).toBeDefined();
      expect(route.priority, route.path).toBeGreaterThan(0);
    }
  });
});

describe("rootMetadata", () => {
  it("sets the metadata base, the default title and a large Twitter card", () => {
    const metadata = rootMetadata();
    expect(metadata.metadataBase?.toString()).toBe(`${site.url}/`);
    expect(metadata.title).toEqual({ default: site.name, template: site.titleTemplate });
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
    expect(metadata.openGraph).toMatchObject({ siteName: site.name, locale: site.locale });
  });

  it("emits no Search Console tag while GOOGLE_SITE_VERIFICATION is unset", () => {
    expect(rootMetadata().verification).toBeUndefined();
  });
});

describe("rootMetadata with GOOGLE_SITE_VERIFICATION set", () => {
  afterEach(() => {
    vi.doUnmock("~/shared/config/env");
    vi.resetModules();
  });

  it("emits the Search Console verification tag", async () => {
    vi.resetModules();
    vi.doMock("~/shared/config/env", async (importOriginal) => {
      const { env } = await importOriginal<typeof import("~/shared/config/env")>();
      return {
        env: new Proxy(env, {
          get: (target, key) =>
            key === "GOOGLE_SITE_VERIFICATION"
              ? "token_123-abc"
              : target[key as keyof typeof target],
        }),
      };
    });
    const { rootMetadata: withToken } = await import("./metadata");
    expect(withToken().verification).toEqual({ google: "token_123-abc" });
  });
});
