# Implementation Plan: Sky billboards on the home hill

**Goal:** Two sky billboards on posts on wide screens, three billboards in all there (A 320 x 160px, B 180 x 140px, today's unchanged), one on phones.

**Architecture:** Two new slot names and shapes in the shared ad-slot rules; a `SkyBillboard` frame in home-hill; `home-modes.tsx` places them; `home-live.tsx` feeds pinned drawings 2 and 3.

**Tech Stack:** React 19, Next.js, Tailwind, Vitest, Storybook, axe.

**Spec:** `.kiro/specs/home-billboards/requirements.md` and `design.md`; WeiShen's sketch `/Users/sklo/.kiro/crew/uploads/2320ced892984ea2a4e38e0770bc9ad1_pasted-image-20261203-162316756.png`.

## Global Constraints

- Sky boards only from 1180px wide; below that, not rendered at all.
- Board A 320 x 160px (above Ghost Rooms), board B 180 x 140px (above the gap between Ghost Rooms and Doodle Requests); today's board unchanged; no layout shift.
- No board covers a mode sign, button, title or the sun; the kite keeps clear of board A.
- No database change; no new dependency. Do not edit any file under `src/features/daily-dig/` (other plans own them).

## Review Focus

- A window resized across 1180px: the boards appear and vanish with no error and no stale view count.
- 0, 1 or 2 pinned drawings: the empty boards show the fallback, and only one House_Card shows on the page.
- 1180px exactly: board A clears the title, the kite and the Ghost Rooms sign; board B fits the gap and clears both signs.
- A scribble dragged across a board: it does not start on the board, and the board's link still works.
- Dark theme: frame, posts and card text stay readable.

## Tasks

- [ ] 1. Slots, sky frame and placement (superseded: the sky boards were removed in 118f6d4 and replaced by home-hill-billboards)
  - Files: modify `src/shared/components/ad-slot-rules.ts`, `ad-slot-rules.test.ts`, `ad-slot.test.tsx`, `ad-slot.tsx` only if a shape switch needs it; create `src/features/home-hill/components/sky-billboard.tsx`, `sky-billboard.test.tsx`; modify `home-modes.tsx`, `home-live.tsx`, the home-modes stories file; create `.kiro/specs/home-billboards/{requirements,design,tasks}.md` from the conductor's text.
  - Produces: slots `home-sky-a` (`sky-wide`) and `home-sky-b` (`sky-small`); `home-billboard` unchanged; `SkyBillboard`; `useWideSky(): boolean`; `HomeModes` props `skyA?` and `skyB?`.
  - Step 1: failing tests: `AD_SLOTS` includes the two new slots with their shapes; `SLOT_SHAPE_CLASSES["sky-wide"]` is `"h-[160px] w-[320px]"` and `["sky-small"]` is `"h-[140px] w-[180px]"`; every existing slot keeps its shape; `SLOT_LABELS` are "Billboard, sky left" and "Billboard, sky right" and all labels stay unique; `useWideSky` is false on the server and when `matchMedia` says narrow, true when wide; `HomeModes` renders no sky board when `useWideSky` is false.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement as design.md says. Step 4: `make test-unit` PASS.
  - Step 5: `home-live.tsx` passes `pinned[1] ?? null` and `pinned[2] ?? null`.
  - Step 6: stories at 1180px, 1440px, 1700px (0, 1, 3 pinned; light and dark) and 390px. Open them and compare with the sketch: nothing overlaps, the kite is clear.
  - Step 7: `make test-unit`, lint and typecheck PASS; commit.
  - _Requirements: H1.1-H1.5, H2.1-H2.2, H3.1-H3.3, H4.1-H4.3_
