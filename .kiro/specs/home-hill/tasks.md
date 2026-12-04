# home-one-hill tasks

- [x] 1. Save the 3 spec files (biome format --write them).
- [ ] 2. Before shots at 320, 390, 700, 1024, 1179, 1180, 1440 px, light and dark (real dark = html class 'dark'). Use Storybook on port 6109 only. Save in scratch/batch3/one-hill/before/. Retake the phone and tablet before shots after the legal commit lands. (open: before shots not recorded)
- [x] 3. Tests first, see them fail, keep the red output.
- [x] 4. Build land.tsx parts first. Edit home-modes.tsx only after the go.
- [x] 5. make test-unit, make lint, make typecheck, knip, make anti-slop, make policy. No e2e, no make test.
- [ ] 6. After shots, same sizes, in scratch/batch3/one-hill/after/. View every one. The top down to the Daily Dig hill line must match before at each phone and tablet width. 1180 and 1440 must match fully. Report diffs in px. (open: after shots not recorded)
- [x] 7. Commit on local main with explicit paths, not pushed. Stop Storybook on 6109.

## From home-hill-billboards

- [x] 1. Save the spec files (first round).
- [x] 2. Hill row, mount rules and notice-board legs built on d9c6dc3 (committed).
- [x] 3. Unknown width mounts nothing; reserved bottom box; copy.test.ts line 114 updated (approved).
- [x] 4. Re-plan: row moved below the buttons row; land grows by `extend`; the hill keeps its place.
- [x] 5. Placement and land tests red: row after buttons row, viewBox 1440 by 880, row height 260.
- [x] 6. land.tsx `extend` prop; HillRow after the zones grid; HILL_ROW_HEIGHT 260; tests green.
- [ ] 7. Before shots from a worktree of 0121af7 at 1180 to 2560, light and dark, plus the server test red output. (open: before shots not recorded)
- [ ] 8. After shots from port 6106 at the same widths. (open: after shots not recorded)
- [ ] 9. Pixel comparison from the top down to the buttons row; board width and overlap measurement. (open: pixel comparison not recorded)
- [x] 10. make test-unit, typecheck, lint, knip, anti-slop, policy.
- [x] 11. Commit with explicit paths on local main as a follow-up to d9c6dc3.

## From home-billboards

**Goal:** Two sky billboards on posts on wide screens, three billboards in all there (A 320 x 160px, B 180 x 140px, today's unchanged), one on phones.

**Architecture:** Two new slot names and shapes in the shared ad-slot rules; a `SkyBillboard` frame in home-hill; `home-modes.tsx` places them; `home-live.tsx` feeds pinned drawings 2 and 3.

**Tech Stack:** React 19, Next.js, Tailwind, Vitest, Storybook, axe.

**Spec:** `.kiro/specs/home-hill/requirements.md` and `design.md`; WeiShen's sketch `/Users/sklo/.kiro/crew/uploads/2320ced892984ea2a4e38e0770bc9ad1_pasted-image-20261203-162316756.png`.

### Global Constraints

- Sky boards only from 1180px wide; below that, not rendered at all.
- Board A 320 x 160px (above Ghost Rooms), board B 180 x 140px (above the gap between Ghost Rooms and Doodle Requests); today's board unchanged; no layout shift.
- No board covers a mode sign, button, title or the sun; the kite keeps clear of board A.
- No database change; no new dependency. Do not edit any file under `src/features/daily-dig/` (other plans own them).

### Review Focus

- A window resized across 1180px: the boards appear and vanish with no error and no stale view count.
- 0, 1 or 2 pinned drawings: the empty boards show the fallback, and only one House_Card shows on the page.
- 1180px exactly: board A clears the title, the kite and the Ghost Rooms sign; board B fits the gap and clears both signs.
- A scribble dragged across a board: it does not start on the board, and the board's link still works.
- Dark theme: frame, posts and card text stay readable.

### Tasks

- [ ] 1. Slots, sky frame and placement (superseded: the sky boards were removed in 118f6d4 and replaced by home-hill-billboards)
  - Files: modify `src/shared/components/ad-slot-rules.ts`, `ad-slot-rules.test.ts`, `ad-slot.test.tsx`, `ad-slot.tsx` only if a shape switch needs it; create `src/features/home-hill/components/sky-billboard.tsx`, `sky-billboard.test.tsx`; modify `home-modes.tsx`, `home-live.tsx`, the home-modes stories file; create `.kiro/specs/home-hill/{requirements,design,tasks}.md` from the conductor's text.
  - Produces: slots `home-sky-a` (`sky-wide`) and `home-sky-b` (`sky-small`); `home-billboard` unchanged; `SkyBillboard`; `useWideSky(): boolean`; `HomeModes` props `skyA?` and `skyB?`.
  - Step 1: failing tests: `AD_SLOTS` includes the two new slots with their shapes; `SLOT_SHAPE_CLASSES["sky-wide"]` is `"h-[160px] w-[320px]"` and `["sky-small"]` is `"h-[140px] w-[180px]"`; every existing slot keeps its shape; `SLOT_LABELS` are "Billboard, sky left" and "Billboard, sky right" and all labels stay unique; `useWideSky` is false on the server and when `matchMedia` says narrow, true when wide; `HomeModes` renders no sky board when `useWideSky` is false.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement as design.md says. Step 4: `make test-unit` PASS.
  - Step 5: `home-live.tsx` passes `pinned[1] ?? null` and `pinned[2] ?? null`.
  - Step 6: stories at 1180px, 1440px, 1700px (0, 1, 3 pinned; light and dark) and 390px. Open them and compare with the sketch: nothing overlaps, the kite is clear.
  - Step 7: `make test-unit`, lint and typecheck PASS; commit.
  - _Requirements: H1.1-H1.5, H2.1-H2.2, H3.1-H3.3, H4.1-H4.3_

## From home-legal-bottom

- [x] 1. Save the 3 spec files (requirements.md, design.md, tasks.md) and format them with biome.
- [ ] 2. Take before shots of the home page at 320, 390, 700, 1024, 1179 and 1440 px, light and dark, in scratch/batch3/legal-bottom/before/. (open: before shots not recorded)
- [x] 3. Write the failing test in home-modes.test.tsx, run it, and keep the red output.
- [x] 4. Make the two class changes in home-modes.tsx (Daily Dig copy and bottom wrapper).
- [x] 5. Run make test-unit, make lint, make typecheck, knip, make anti-slop and make policy. No e2e and no make test.
- [ ] 6. Take after shots at the same sizes in scratch/batch3/legal-bottom/after/, view them, and compare 1440 px with the before shot pixel for pixel. (open: after shots not recorded)
- [x] 7. Commit home-modes.tsx, home-modes.test.tsx and the spec files on local main with explicit paths, not pushed. Stop Storybook on port 6108.

## From home-sign-links

- [x] 1. Save the spec files.
- [x] 2. Before screenshots at 320, 700, 1180, 1440, light and dark.
- [x] 3. Write home-modes.test.tsx, run it, see it fail (red).
- [x] 4. Add href to ModeSign, the Link inside the h2 with the stretched layer, inherited colour, focus ring.
- [x] 5. Run the test green; run make test-unit, make lint, make typecheck, make knip, make anti-slop, make policy.
- [x] 6. After screenshots, pixel compare with step 2.
- [x] 7. Tick these boxes, commit with explicit paths on local main.
