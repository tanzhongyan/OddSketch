import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { routeOf, seoRoutes } from "./routes";

const appDir = resolve(import.meta.dirname, "../../app");

/** Every `page.tsx` under `src/app`, as a route path such as `/rooms/[code]`. */
function pageRoutes(): { route: string; dir: string }[] {
  return readdirSync(appDir, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file === "page.tsx" || file.endsWith("/page.tsx"))
    .map((file) => {
      const dir = file.slice(0, -"page.tsx".length).replace(/\/$/, "");
      const route = `/${dir
        .split("/")
        .filter((part) => part && !part.startsWith("("))
        .join("/")}`;
      return { route, dir };
    });
}

function covers(registered: { path: string; tree?: boolean }, route: string): boolean {
  if (registered.path === route) return true;
  return registered.tree === true && route.startsWith(`${registered.path}/`);
}

const exportsMetadata = (source: string) =>
  /export const metadata\b/.test(source) || /export async function generateMetadata\b/.test(source);

const usesBuilder = (source: string) =>
  /export const metadata = pageMetadata\(/.test(source) ||
  (/export async function generateMetadata\b/.test(source) && /pageMetadata\(/.test(source));

function read(dir: string, file: string): string | null {
  const path = join(appDir, dir, file);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

describe("route registry coverage", () => {
  const pages = pageRoutes();

  it("finds the app's pages", () => {
    expect(pages.length).toBeGreaterThan(10);
  });

  it.each(pages.map((page) => [page.route, page] as const))("%s is in the registry", (route) => {
    expect(seoRoutes.some((registered) => covers(registered, route))).toBe(true);
  });

  it.each(pages.map((page) => [page.route, page] as const))(
    "%s gets its metadata from pageMetadata, on the page or a layout above it",
    (_route, { dir }) => {
      const parts = dir ? dir.split("/") : [];
      const levels = parts.map((_, i) => parts.slice(0, parts.length - i).join("/"));
      const page = read(dir, "page.tsx") ?? "";
      const layouts = levels.map((level) => read(level, "layout.tsx") ?? "");
      const sources = [page, ...layouts].filter(exportsMetadata);
      expect(sources.length).toBeGreaterThan(0);
      for (const source of sources) expect(usesBuilder(source)).toBe(true);
    },
  );

  it.each(seoRoutes.filter((route) => route.index).map((route) => [route.path] as const))(
    "%s has its own Open Graph image",
    (path) => {
      const dir = path === "/" ? appDir : join(appDir, path);
      expect(existsSync(join(dir, "opengraph-image.tsx"))).toBe(true);
    },
  );
});

describe("routeOf", () => {
  it("returns the registered entry", () => {
    expect(routeOf("/shop").path).toBe("/shop");
  });
});

describe("routeOf refusal", () => {
  it("throws for a path that is not in the registry", () => {
    expect(() => routeOf("/not-a-route" as Parameters<typeof routeOf>[0])).toThrow(
      "No SEO route for /not-a-route",
    );
  });
});
