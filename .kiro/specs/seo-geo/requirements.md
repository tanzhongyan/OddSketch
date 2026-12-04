# SEO and GEO (requirements)

Problem: every route hand-writes its own `export const metadata` (17 routes). The sitemap lists only `/`, `/privacy`, `/terms` and `/refund`, so `/daily`, `/rooms`, `/shop` and `/sponsor` are missing. There is one root OG image, no structured data and no `llms.txt`. AI answer engines (GEO) and link previews get little to work with.

## Introduction

One typed builder in `src/shared/seo/` makes every route's metadata, OG image and JSON-LD. Routes give a small typed input; the builder owns canonical URLs, Open Graph, Twitter cards and robots rules. GEO adds machine-readable facts: `llms.txt`, JSON-LD for the game and the FAQ, and plain-language answers on the home page.

## Requirements

### G1 One builder

1. THE app SHALL expose `pageMetadata(input)` returning Next `Metadata`. `input = { path, title, description, image?, index?: boolean }`.
2. Every route under `src/app/` SHALL use `pageMetadata` (or `generateMetadata` calling it). A test SHALL fail when a `page.tsx` exports metadata built any other way.
3. THE builder SHALL set the canonical URL from `site.url + path`, Open Graph (type, url, title, description, image 1200×630, site name, locale), Twitter `summary_large_image`, and `robots` (`index: false` for `/admin`, `/account`, `/dev/*`, and room codes).
4. Titles SHALL be at most 60 characters and descriptions 70 to 160 characters. A unit test SHALL check every route's input.

### G2 Discoverability

1. THE sitemap SHALL list every public, indexable route from one route registry (the same list `pageMetadata` checks), with `changeFrequency` and `priority`.
2. robots.txt SHALL keep disallowing `/api/` and `/admin`, and SHALL allow known AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) explicitly.
3. Every indexable route SHALL have an OG image generated with `next/og` from one shared template (logo, route title, brand colours from tokens). Routes MAY pass a subtitle.

### G3 GEO

1. THE app SHALL serve `/llms.txt` (and `/llms-full.txt`) generated from the route registry and a short product summary: what OddSketch is, the game modes, pricing in plain words, and links.
2. THE home page SHALL embed JSON-LD `VideoGame` (name, description, genre, playMode, applicationCategory `Game`, offers free) and `Organization`.
3. THE home page (or a `/how-to-play` section) SHALL hold a short FAQ: what it is, is it free, how the daily works, how rooms work, and is my drawing stored. It SHALL be marked up as `FAQPage` JSON-LD with the same text as the visible copy.
4. JSON-LD SHALL come from typed builders in `src/shared/seo/` and be validated by unit tests against required fields.

### G4 Checks

1. Lighthouse SEO score SHALL be 100 on `/`, `/daily` and `/rooms` in the existing preview checks.
2. Room pages (`/rooms/<code>`) SHALL keep a share-friendly title and image but stay `noindex`.

## Not doing

- Blog or content marketing pages.
- Paid search, Search Console verification (owner action, recorded in the runbook).
