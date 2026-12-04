# Requirements: Dig Juice

Approved by WeiShen on 2026-12-03.

## Introduction

The Daily Dig shaft draws a generic shovel icon and each hit only tilts it 20 degrees. This spec shows the player's equipped tool, makes each hit feel like a hit, adds layer, tier and tool effects, and adds optional sound made in code. Phone vibration is out of scope (iPhone browsers ignore it).

## Requirements

### R1. Equipped tool in the shaft

1. The shaft SHALL show the player's equipped tool picture (`/cosmetics/<id>.svg`), about 56px tall at 340px shaft width.
2. Guests, or a player whose profile has not loaded or failed to load, SHALL see the Wobble Spade.
3. The broken-tool line SHALL use the equipped tool's name and its own break quirk.
4. Changing the tool in the shop SHALL change the shaft on the next visit to /daily.

### R2. Each hit feels like a hit (one hit per block; 2 to 8 blocks, by tier)

1. Swing: the tool pulls back, then strikes down.
2. Bump: the shaft jolts down 6px and back on each hit, and the dig face flashes white for 80ms.
3. Dirt bits: 10 to 16 crumbs in the current layer's colour burst out and fade within 500ms.
4. Metre pop: "+N m" floats up beside the tool on each hit. N is that hit's share of the round's metres; the shares add up to the round's metres exactly.

### R3. Layer break

1. When the dig crosses into a new layer, the layer name SHALL pop bigger for 300ms, and a crack line SHALL flash at the border.

### R4. Tier find

1. At the end of a successful dig, a gem for the tier SHALL burst out of the dig face with a ring of 20 sparks and glow: crumb, pebble, nugget, crystal, relic or moonstone, in the tier's colour. Higher tiers glow longer, using the existing `REVEAL_MS`.
2. A failed dig SHALL show no gem. The current shake stays.

### R5. Tool quirks

1. Each tool SHALL have one move style:

| Style  | Tools                                                                                       | Move              |
| ------ | ------------------------------------------------------------------------------------------- | ----------------- |
| scoop  | wobble-spade, big-spoon, duck-scoop, sandcastle-scoop, map-trowel, golden-spoon, suds-scoop | Swing down        |
| pick   | pointy-pete, moon-rock-pick, candy-corn-pick, spoke-pick                                    | Wide arc strike   |
| drill  | twirly-drill, espresso-auger                                                                | Spins and wobbles |
| hammer | brrrt-hammer                                                                                | Fast small shakes |
| truck  | chonk-digger                                                                                | Bounces           |

2. A tool not on the list SHALL use scoop.

### R6. Sound

1. Each hit SHALL make a thud. A layer break SHALL make a clink. The tier find SHALL make a ding, and higher tiers ring higher. A failed dig SHALL make a low bonk.
2. Each move style SHALL change the hit sound a little. Duck Scoop's hit is a short squeak.
3. Sound SHALL be off by default. A speaker button in the shaft card's title row, between "The Shaft" and the depth, SHALL turn it on and off, and the choice SHALL be saved on that device.
4. All sounds SHALL be made in code with Web Audio. The repo SHALL get no sound files.
5. Where Web Audio is missing (server render, tests, old browsers) every sound call SHALL do nothing and never throw.

### R7. Limits

1. The dig SHALL still end within 3s (`DIG_MAX_MS`), and tap-to-skip SHALL still work. A skip stops the remaining hit effects and sounds.
2. With reduced motion on, there SHALL be no swing, bump, dirt bits or crack. The gem and "+m" SHALL fade in instead.
3. Mobile: everything SHALL work from 320px wide up, with touch. The speaker button SHALL be at least 44x44px. Effects SHALL stay inside the shaft and never cause sideways scroll.

## From dig-summary-juice

Agreed with WeiShen on 2026-12-03.

### Introduction

The completion page (`daily-summary.tsx`) uses about 830px of a 1600px page. The shaft is capped at 320px wide and its height follows the metres, so a 101 m day gets a 387px shaft. The end of the sequence (total, crown, round cards) only fades in. This spec makes the page bigger and the ending explosive.

### Requirements

#### S1. Size

1. From 700px wide, the page content SHALL be centred and up to 1180px wide.
2. The shaft SHALL be 320px wide from 700px, and 420px wide from 1180px. Phones (below 700px) keep one column at full width.
3. The shaft window SHALL be at least 60% of the screen height (`60svh`), at most 720px, whatever the metres. A short dig fills the rest with ground below the total.
4. The total ("101 m") SHALL go from `text-7xl` to `text-8xl` from 700px, and the layer line from `text-3xl` to `text-4xl`. Phones keep today's sizes.
5. The round cards on the shaft SHALL go from 48px to 72px wide from 1180px.

#### S2. Explosive ending

1. Total slam: when the count-up ends, the total SHALL scale from 1.6 to 1 in 250ms, and the page SHALL shake 8px for 300ms.
2. Confetti: at the slam, 40 to 60 confetti bits in the tier colours SHALL burst from the total and fall out of view within 1200ms.
3. Card pop: each round card SHALL pop in with a bounce (scale 0 to 1.25 to 1, 300ms) as the camera passes it, instead of today's fade.
4. Crown: the "Best find" tag SHALL drop in from above with a bounce.
5. A day with a moonstone round, or deeper than 90% of diggers (`beatPercent >= 90`), SHALL use twice the confetti. (The summary has no best-ever flag.)

#### S3. Limits

1. The whole sequence SHALL still end at `SUMMARY_TOTAL_MS` (3200ms), plus the confetti fall. Tap-to-skip SHALL still jump to the end with no confetti.
2. Reduced motion: no slam, shake, confetti or bounce; everything fades in as today.
3. Confetti SHALL be made in code (no files, no new dependency), stay inside the page, and never block taps on the buttons.
4. Mobile: works from 320px wide with no sideways scroll; buttons keep their 44px tap height.
