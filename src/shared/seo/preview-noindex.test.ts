import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Loads the robots route and the metadata builder as a Vercel preview deployment sees them. */
async function asPreview() {
  vi.resetModules();
  vi.doMock("~/shared/config/env", async (importOriginal) => {
    const { env } = await importOriginal<typeof import("~/shared/config/env")>();
    return {
      env: new Proxy(env, {
        get: (target, key) =>
          key === "VERCEL_ENV" ? "preview" : target[key as keyof typeof target],
      }),
    };
  });
  const [{ default: robots }, metadata, { routeOf }] = await Promise.all([
    import("~/app/robots"),
    import("./metadata"),
    import("./routes"),
  ]);
  return { robots, ...metadata, routeOf };
}

describe("on a Vercel preview deployment", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.doUnmock("~/shared/config/env");
    vi.resetModules();
  });

  it("robots.txt disallows everything for every agent", async () => {
    const { robots } = await asPreview();
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
  });

  it("the root metadata is noindex and nofollow", async () => {
    const { rootMetadata } = await asPreview();
    expect(rootMetadata().robots).toEqual({ index: false, follow: false });
  });

  it("an indexable page is noindex too, so no page can override the preview", async () => {
    const { pageMetadata, routeOf } = await asPreview();
    expect(pageMetadata(routeOf("/daily")).robots).toEqual({ index: false, follow: false });
  });

  it("production metadata stays indexable", async () => {
    const { rootMetadata, pageMetadata, routeOf } = await import("./metadata").then(
      async (metadata) => ({ ...metadata, ...(await import("./routes")) }),
    );
    expect(rootMetadata().robots).toBeUndefined();
    expect(pageMetadata(routeOf("/daily")).robots).toEqual({ index: true, follow: true });
  });
});
