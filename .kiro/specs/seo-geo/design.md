# Design

## Module `src/shared/seo/`

- `routes.ts`: the route registry: `{ path, title, description, index, changeFrequency, priority, ogSubtitle? }[]` for every static public route. Dynamic routes (rooms by code, board campaigns) register a pattern with `index: false` or a generator.
- `metadata.ts`: `pageMetadata(input)`. It reads `site` from `~/shared/config/site` (no new env). It is the only place that writes `openGraph`, `twitter`, `alternates.canonical` and `robots`.
- `og-template.tsx`: one `ImageResponse` JSX template. Each route gets an `opengraph-image.tsx` that calls `ogImage({ title, subtitle })`, so there's one line per route. Fonts come from the existing brand font files; if a font file must be fetched, cache it at module scope.
- `json-ld.ts`: `videoGameLd()`, `organizationLd()`, `faqLd(items)`, and a `<JsonLd data={…} />` server component that renders `<script type="application/ld+json">` with `JSON.stringify` escaping `<`.
- `llms.ts`: builds the text for `src/app/llms.txt/route.ts` and `src/app/llms-full.txt/route.ts` from `routes.ts` plus `faq.ts`. Static (`export const dynamic = "force-static"`).
- `faq.ts`: FAQ items, the single source for the visible FAQ and `faqLd`.

## Routes

- Replace each `export const metadata` with `export const metadata = pageMetadata(routeOf("/shop"))`.
- `rooms/[code]` and `daily` keep `generateMetadata` but call `pageMetadata`.
- `sitemap.ts` maps `routes.filter(r => r.index)`.
- `robots.ts` adds per-agent allow rules for the AI crawlers.

## Tests

- `metadata.test.ts`: canonical, OG and Twitter shape; title and description length for every registry entry.
- `routes.test.ts`: every `src/app/**/page.tsx` path appears in the registry (glob the folder); every indexable registry entry has an `opengraph-image.tsx`.
- `json-ld.test.ts`: required fields; `</script>` in text is escaped.
- `llms.test.ts`: lists every indexable route.
- An ast-grep rule or test that forbids `openGraph:` outside `src/shared/seo/`.
