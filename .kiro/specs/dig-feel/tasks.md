# Tasks

UI: dispatch with model opus. Start by re-checking every repro item on current main (WeiShen's daily-dig-* work may cover some). Record the result in this file.

- [x] 1 Re-check on main (7e3f5e3, 2026-12-04, desktop 1440×900 and phone 390×844). Fixed before this spec: the shovel float (f7cfc0c) and the Board card position (7e3f5e3). Built inside WeiShen's files (`dig-plan.ts`, `dig-scene.tsx`, `shaft-column.tsx`, `dig-sound.ts`), keeping their hit-stop, dirt fountain, layer break, crunch and confetti.
  - Still open: DF1.1 (depth glided), DF1.2 (even strikes, the last one landing at the end of the reveal), DF1.3 (a 56 px tool in a 316 px view), DF2.1 (a lilac Bone Attic slab inside Gem Pocket on a 210 to 280 m dig), DF2.2 (a flash 60% wide over a 40% hole), DF2.3 (ruler ticks scrolled under the chip), DF3.2 scroll (round 5 opened 83 px down), and DF4.1, DF4.2 and DF4.3.
  - Dropped, already met: DF1.4 shake on every strike (WeiShen's jolt already ran on each hit, so it is only re-scaled by tier here). DF3.2 height: the phone shaft card is 460 px against a 501 px drawing card. DF3.2 Bury: it sits above the nav, which hides while drawing.
  - Dropped, superseded: DF3.1. `drawing-board-fill` R1 makes the board the largest 4:3 that fits, which at 1440×900 is height-bound (449×337 in a 712 px card). The stage fits the viewport (138 to 886 px), and only the bottom slot below it scrolls.
- [x] 2 DF1: one depth step per strike, a tempo ramp from a 380 ms first gap down to a fastest gap of 300 ms (Crumb) to 250 ms (tiers 4 to 6), with the last 20% at the fastest gap for tiers 4 to 6, a tool 40% of the shaft's width, and a shake on every strike of 2 px up to 2 to 6 px by tier. Reduced motion steps gently. Tests are in `dig-plan.test.ts`.
- [x] 3 DF2: the hole grows with depth and has no cover patch. The flash stays inside the hole. The chip moves to the right, clear of the ruler.
- [x] 4 DF3: each new round scrolls to the top.
- [x] 5 DF4: "Reached" appears when the counter lands. The percentile line hides when it is null or 0. "Answer a Doodle Request" uses the purple ink link.
- [x] 6 DF4b: `TIER_PAYOFF` escalates strikes, tempo, build-up, shake, dirt, sound, the cheer stamp and confetti. Moonstone alone gets the finale: a slow-motion swing, the gem flash and a kaboom. Reduced motion keeps the strikes, sounds and lines.
- [x] 7 Performance: the scene redraws on strikes, the build-up and the landing only (24 renders for a Moonstone dig, not one per frame). The camera glides by transform, and the payoff animates transform and opacity only.
- [x] 8 Shots and recordings (tier 1 and 6 before, tiers 1, 4 and 6 after, desktop and phone). Gates: typecheck, lint, anti-slop, contrast, and the daily-dig unit tests.
