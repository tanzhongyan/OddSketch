# Tasks

The FAQ and OG template are UI: dispatch with model opus. The rest is the coding tier.

- [ ] 1 `routes.ts` and `metadata.ts`, with tests first (length, canonical, robots).
- [ ] 2 Move every route to `pageMetadata`. Add the registry coverage test and the guard against `openGraph:` outside the module.
- [ ] 3 Sitemap from the registry; robots AI-crawler rules. Update `src/app/robots.test.ts`.
- [ ] 4 OG template and one `opengraph-image.tsx` per indexable route (opus). Shots of three images.
- [ ] 5 JSON-LD builders, `faq.ts`, the visible FAQ on the home page (coordinate with WeiShen: the home page is theirs; add it as a section below the hill, or on `/how-to-play` if the home layout can't take it).
- [ ] 6 `llms.txt` and `llms-full.txt` routes and tests.
- [ ] 7 Gates: `make verify build knip`. Lighthouse SEO 100 on `/`, `/daily` and `/rooms` via `make lighthouse`.
