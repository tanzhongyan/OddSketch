# Design

## Module `src/shared/components/share/`

- `payload.ts`: `SharePayload` type, `shareTargets` (id, label, logo, `href(payload)` or `action`), and `withUtm(url, target, campaign)`. Pure. Unit-tested.
- `logos.tsx`: inline SVG brand marks (WhatsApp, Telegram, Facebook, X, Instagram), `aria-hidden`, coloured with brand hex constants kept in this file only. Add a narrow `no-raw-hex` exception for it, or put the colours in `packages/shared/tokens.ts` as `brand.*` share tokens. Prefer tokens.
- `share-sheet.tsx` (`"use client"`): Base UI dialog from `src/shared/components/ui/`. Grid of targets, an image preview when `payload.image` exists, a Copy row, a "More…" row when `navigator.share` exists.
- `use-share-sheet.ts`: `const { open, sheet } = useShareSheet(payload)` so callers render `{sheet}` and wire `open` to their own button.
- `index.ts` exports only `ShareSheet`, `useShareSheet` and `SharePayload`.

Web share URLs:

- WhatsApp: `https://api.whatsapp.com/send?text=<text url>` (the `wa.me` redirect turns 4-byte emoji such as the tier squares into U+FFFD)
- Telegram: `https://t.me/share/url?url=<url>&text=<text>`
- Facebook: `https://www.facebook.com/sharer/sharer.php?u=<url>`
- X: `https://x.com/intent/post?text=<text>&url=<url>`

## Callers

- `daily-dig/components/share-button.tsx` becomes a thin button that opens the sheet. Image comes from the existing `paintShareCard`. Delete `buildShareText` in `share.ts` or `buildRunShareText` in `run/view.ts`, whichever has fewer callers. Keep one, matching the spec text in R S4.1.
- `ghost-rooms/components/invite-link.tsx` keeps the copy box and adds a "Share" button.
- The room results screen adds a Share button. Its result card is painted in `ghost-rooms/components/result-card.ts`, reusing the Daily card's canvas helpers. If those helpers live in daily-dig, move the generic parts to `src/shared/lib/canvas-card.ts` first (prefactor).

## Tests

- `payload.test.ts`: each href encodes text and URL, and adds UTM. Property test: arbitrary unicode text round-trips through `decodeURIComponent`.
- `share-sheet.test.tsx`: renders every target with a label; Copy calls the clipboard; the clipboard failure shows the fallback box; Escape closes it; "More…" is hidden without `navigator.share`.
- Storybook story for each payload shape (no image, image). Light and dark.
