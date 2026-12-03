# Requirements: Bigger, louder Daily Dig completion page

Agreed with WeiShen on 2026-12-03.

## Introduction

The completion page (`daily-summary.tsx`) uses about 830px of a 1600px page. The shaft is capped at 320px wide and its height follows the metres, so a 101 m day gets a 387px shaft. The end of the sequence (total, crown, round cards) only fades in. This spec makes the page bigger and the ending explosive.

## Requirements

### S1. Size

1. From 700px wide, the page content SHALL be centred and up to 1180px wide.
2. The shaft SHALL be 320px wide from 700px, and 420px wide from 1180px. Phones (below 700px) keep one column at full width.
3. The shaft window SHALL be at least 60% of the screen height (`60svh`), at most 720px, whatever the metres. A short dig fills the rest with ground below the total.
4. The total ("101 m") SHALL go from `text-7xl` to `text-8xl` from 700px, and the layer line from `text-3xl` to `text-4xl`. Phones keep today's sizes.
5. The round cards on the shaft SHALL go from 48px to 72px wide from 1180px.

### S2. Explosive ending

1. Total slam: when the count-up ends, the total SHALL scale from 1.6 to 1 in 250ms, and the page SHALL shake 8px for 300ms.
2. Confetti: at the slam, 40 to 60 confetti bits in the tier colours SHALL burst from the total and fall out of view within 1200ms.
3. Card pop: each round card SHALL pop in with a bounce (scale 0 to 1.25 to 1, 300ms) as the camera passes it, instead of today's fade.
4. Crown: the "Best find" tag SHALL drop in from above with a bounce.
5. A day with a moonstone round, or deeper than 90% of diggers (`beatPercent >= 90`), SHALL use twice the confetti. (The summary has no best-ever flag.)

### S3. Limits

1. The whole sequence SHALL still end at `SUMMARY_TOTAL_MS` (3200ms), plus the confetti fall. Tap-to-skip SHALL still jump to the end with no confetti.
2. Reduced motion: no slam, shake, confetti or bounce; everything fades in as today.
3. Confetti SHALL be made in code (no files, no new dependency), stay inside the page, and never block taps on the buttons.
4. Mobile: works from 320px wide with no sideways scroll; buttons keep their 44px tap height.
