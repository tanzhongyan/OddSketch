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
