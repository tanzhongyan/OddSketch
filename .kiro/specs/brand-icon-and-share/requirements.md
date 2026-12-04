# Brand icon, search appearance and share previews (requirements)

Owner ask (2026-12-04): Google shows a generic globe icon and `http://oddsketch.io` for the site. The app icon is still the template letter "O". The owner wants a unique pencil or crayon icon that looks like it is drawing on a surface and adapts to light and dark backgrounds, search results that look right, and professional previews when links are shared on WhatsApp, X and other apps.

Repro on 2026-12-04: `/icon` is a 64 px "O" on a dark square; `/favicon.ico` and `/manifest.webmanifest` return 404; JSON-LD has `VideoGame` and `Organization` but no `WebSite`; `Organization.logo` points at the 64 px "O"; share cards are text-only notebook cards, and room invites and Daily results reuse the section card.

## BI1 Icon

1. The icon SHALL be a crayon or pencil mid-stroke on a surface, with a short drawn mark, unique to OddSketch and built from brand tokens.
2. An SVG favicon SHALL adapt to light and dark browser themes (`prefers-color-scheme` inside the SVG) and stay legible at 16 px.
3. The app SHALL also serve `favicon.ico` (16, 32 and 48 px), PNG icons at 192 and 512 px (one maskable), and a 180 px Apple touch icon, all from one source drawing.
4. A web app manifest SHALL name the app, set theme and background colours from tokens, and list the icons.
5. Three icon directions SHALL be drawn and compared at 16, 32 and 180 px on light and dark backgrounds before one is chosen. The ticket records the choice and the rejected options.

## BI2 Search appearance

1. JSON-LD SHALL add a `WebSite` entry with `name` "OddSketch" and an `alternateName`, so Google can show the site name.
2. `Organization.logo` SHALL point at a stable square 512 px PNG, not a hashed route.
3. An optional `GOOGLE_SITE_VERIFICATION` setting SHALL emit the Search Console verification tag when set, read through the env module.
4. Every canonical, sitemap and robots URL SHALL stay on `https://oddsketch.io`.

## BI3 Share previews

1. Each share card SHALL be a 1200×630 PNG under 300 KB, with the key content inside a centred square safe area so WhatsApp's square crop still reads.
2. Cards SHALL look professional: real game imagery (the ghost, the crayon shaft, sample doodles), the new icon as the logo, clear hierarchy, and brand fonts and tokens.
3. A room invite link (`/rooms/<code>`) SHALL get its own card with "Join my Ghost Room" and the room code. It stays `noindex`.
4. A Daily result share SHALL get a card with the depth reached and the layer, with no personal data. Without a result it falls back to the Daily card.
5. Every page SHALL emit `og:title`, `og:description`, an absolute `og:image` with width, height and alt, `og:url`, `og:site_name`, and `twitter:card` `summary_large_image`, all from the SEO module.

## BI4 Proof

1. Tests: the manifest, icon routes and sizes, JSON-LD `WebSite`, the verification tag, card sizes under 300 KB, and the room and result card fallbacks.
2. Shots of the three icon directions, the chosen icon in a light and a dark browser tab, and every share card.
