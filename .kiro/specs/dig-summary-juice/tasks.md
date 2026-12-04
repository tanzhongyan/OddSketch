# Implementation Plan: Bigger, louder Daily Dig completion page

**Goal:** The completion page fills a wide screen and ends with a slam, a shake, confetti and bouncing cards.

**Architecture:** Pure numbers and the confetti layout live in `summary-motion.ts` and `confetti.ts` and are unit-tested. `confetti-burst.tsx` draws the bits. `daily-summary.tsx` hangs every beat off its existing `ms` timeline.

**Tech Stack:** React 19, Next.js, Tailwind, Vitest, fast-check, Storybook.

**Spec:** `.kiro/specs/dig-summary-juice/requirements.md` and `design.md`.

## Global Constraints

- Sequence still ends at `SUMMARY_TOTAL_MS` (3200ms), plus the confetti fall (1200ms).
- Reduced motion: no slam, shake, confetti or bounce; fades as today.
- Works from 320px wide with touch, no sideways scroll; buttons keep 44px height.
- No new dependency and no asset files. Do not edit `motion.ts`, `shaft.tsx`, `shaft-column.tsx`, `dig-scene.tsx`, `daily-page.tsx` or `daily-round.tsx` (dig-juice owns them).

## Review Focus

- A tap during the count-up: the page jumps to the end, with no confetti and no shake.
- A 0 m day (all rounds failed): no confetti, no slam, the shaft still fills 60svh.
- A very deep day (2000 m): the camera still ends on the total at 420px width.
- A 320px phone: confetti and the shake never cause sideways scroll.
- The buttons stay clickable while confetti is falling.

## Tasks

- [x] 1. Bigger page, slam, shake, confetti and card pop
  - Files: create `src/features/daily-dig/components/summary-motion.ts`, `summary-motion.test.ts`, `confetti.ts`, `confetti.test.ts`, `confetti-burst.tsx`; modify `daily-summary.tsx`, `daily-summary.stories.tsx`; create `.kiro/specs/dig-summary-juice/{requirements,design,tasks}.md` from the conductor's text.
  - Produces: the constants in design.md; `confettiCount(summary: RunSummary): number`; `slamScale(msSinceSlam: number): number`; `cardPopScale(msSinceShown: number): number`; `confettiFor(seed: string, count: number): Bit[]`.
  - Step 1: failing tests: `confettiCount` is 0 when `totalMetres` is 0, 40 to 60 for a normal day, and twice that for a day with a moonstone round or `beatPercent >= 90`; `slamScale(0)` is 1.6, `slamScale(250)` and later is 1; `cardPopScale` goes 0, peaks at 1.25, and ends at 1 by 300ms; `confettiFor` gives `count` bits with `delayMs` under 200 and the same seed gives the same bits (fast-check property over seeds and counts 0..120).
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement `summary-motion.ts` and `confetti.ts`. Step 4: `make test-unit` PASS.
  - Step 5: `confetti-burst.tsx` and the `daily-summary.tsx` changes as design.md says: width and height classes, measured box height, px-per-metre from box width, `floorMetres` to fill, slam and 8px shake when the count-up ends (ms 2700), card pop as the camera passes, crown drop, confetti at the slam, skip turns confetti off.
  - Step 6: stories at 320px, 1180px and 1600px, a moonstone day, a 0 m day and reduced motion. Open Storybook at 320px and 1600px and check the layout and that nothing spills sideways.
  - Step 7: `make test-unit`, lint and typecheck PASS; commit.
  - _Requirements: S1.1-S1.5, S2.1-S2.5, S3.1-S3.4_
