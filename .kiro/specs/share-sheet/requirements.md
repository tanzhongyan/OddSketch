# Share sheet (requirements)

Problem: sharing is two one-off pieces. The Daily result uses `navigator.share` or a clipboard copy (`src/features/daily-dig/components/share-button.tsx`). The room invite only copies a link (`src/features/ghost-rooms/components/invite-link.tsx`). There are no app buttons, so desktop players can't share to WhatsApp or X in one tap. Two text builders also disagree: `src/features/daily-dig/share.ts` prefixes "OddSketch" and `src/features/daily-dig/run/view.ts` does not.

## Introduction

Build one reusable share sheet in `src/shared/components/share/`. Every share point in the app opens it with a typed payload: a title, a text, a URL and an optional image. It never calls the server.

## Requirements

### S1 One component, one payload

1. THE app SHALL have one `ShareSheet` component and one `SharePayload` type: `{ title, text, url, image?: () => Promise<File | null>, utm: { campaign } }`.
2. Every share point SHALL open the sheet with a payload built by its feature. No feature SHALL build app links itself.
3. THE sheet SHALL work with a keyboard and a screen reader (dialog role, focus trap, Escape closes, every target has a visible label).

### S2 Targets

1. THE sheet SHALL show WhatsApp, Telegram, Facebook, X, Instagram, and Copy link, each with its brand logo as inline SVG. No icon font, no new runtime dependency.
2. WhatsApp, Telegram, Facebook and X SHALL open their public web share URLs in a new tab with the text and URL encoded.
3. Instagram has no web share URL. Instagram SHALL copy the text and download the image (or use native share with files where supported), then show "Copied. Paste it in your story or post."
4. Copy link SHALL copy `text + url` and show a toast. When the clipboard fails, it SHALL show the text in a selectable box (today's fallback).
5. WHERE `navigator.share` exists, a "More…" target SHALL call it, with the image file when `navigator.canShare({ files })` allows.
6. Every shared URL SHALL carry `utm_source=<target>&utm_medium=share&utm_campaign=<payload.utm.campaign>`.

### S3 Images

1. WHEN a payload has `image`, the sheet SHALL show a preview and a "Save image" action.
2. Image rendering SHALL start only when the sheet opens, and SHALL never block the link targets.

### S4 Share points

1. Daily Dig result: text `Daily Dig #<n> · <m> m · <squares>`, URL `/daily`, image = the existing 1080×1350 card. Use one text builder only (delete the duplicate).
2. Room invite (lobby): text `Join my OddSketch room <code>`, URL `/rooms/<code>`, no image.
3. Room result: text `I <won|came #k> in OddSketch Ghost Rooms`, URL `/rooms`, image = a result card painted with the same canvas helper approach as the Daily card.
4. Analytics: opening the sheet and picking a target SHALL send `share_opened` and `share_target` events through `packages/shared/analytics.ts`.

## Not doing

- Server-rendered share images per result. Static OG images are covered in `seo-geo`.
- Sharing to TikTok or Discord.
