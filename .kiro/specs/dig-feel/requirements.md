# Daily Dig feel and layout (requirements)

Owner asks (2026-12-03): make the dig loud and physical, like "Falling Pickaxe". A much bigger shovel, each strike in sync with the dig, the speed ramping up on deep digs, the soil shaking. No orange artifact on deep digs. A bigger Daily screen, no layout jump on mobile.

WeiShen shipped `daily-dig-explosive-hit` (hit-stop, dirt fountain, layer break, crunchy sound), `daily-dig-confetti`, `daily-dig-card-layout` and `daily-dig-drawing-viewer` on 2026-12-04. This spec covers only what those don't. **Before building, re-check each item below on current main** and drop any that's already fixed. Coordinate with WeiShen before touching the files their specs own.

Repro on 2026-12-04, on code from before WeiShen's commits:

- Depth glides smoothly instead of stepping on each strike (`dig-plan.ts:58-63`).
- The hole is pre-cut to its final depth and a patch in the current layer's colour covers the undug part (`shaft-column.tsx:239,255`). On a deep dig the patch spills an orange or purple slab into the next layer.
- The hit flash is wider than the hole (`:271`).
- The shovel is about 16 px in a 310 px shaft.
- The soil shakes only on a failed dig (`dig-scene.tsx:146`).
- The layer chip covers the depth ruler.
- On desktop the canvas is 438×329 in a 710×670 card.
- On mobile the shaft card grows past the drawing card (1,239 to 1,506 px page), rounds from 3 on start 83 px scrolled, and the Bury button sits behind the bottom nav.
- The summary shows "0 m" while saying "Reached Gold Vein", and reads "Deeper than 0% of diggers".
- "Answer a Doodle Request" is yellow on cream.

## Requirements

### DF0 Goal

Owner (2026-12-04, after a soft review of WeiShen's work): watching the dig SHALL feel fun and exciting, and the excitement SHALL scale with rarity. A common answer is a quick, satisfying dig; a rare answer (tier 4 and up) builds anticipation and lands a big payoff; the rarest tier is the most dramatic moment in the game. Every item below serves this goal, and any item already met on main is dropped.

### DF1 Strikes drive depth

1. Depth SHALL advance in discrete steps, one per shovel strike, each step landing on the strike's impact frame. The number of strikes grows with dig depth.
2. Strike tempo SHALL ramp up through the dig: slow first strikes, then faster, and the last 20% at the fastest tempo for deep digs (≥ tier 4). Total dig time stays within today's budget (no more than 4.7 s).
3. The shovel (or the equipped tool) SHALL be at least 35% of the shaft width.
4. Every strike SHALL shake the soil column (2 to 6 px, scaled with tier) and trigger the strike sound. `prefers-reduced-motion` turns off the shake and keeps a gentle step.

### DF2 No artifacts

1. The shaft SHALL draw the hole growing with depth, with no pre-cut hole and no cover patch. Crossing a layer boundary SHALL never show the previous layer's colour inside the next layer.
2. The hit flash SHALL stay inside the hole's width.
3. The layer chip SHALL never cover the depth ruler.

### DF3 Layout

1. On desktop (≥ 1180 px) the drawing canvas SHALL fill at least 80% of its card's inner width, and the Daily stage SHALL use the viewport height without page scroll at 1440×900.
2. On mobile (390×844) the shaft card SHALL never be taller than the drawing card. Each round SHALL start scrolled to the top of the round. The Bury button SHALL stay above the bottom nav (safe-area aware).

### DF4 Summary text

1. The depth counter and the "Reached <layer>" line SHALL agree at every frame. The line appears when the counter lands.
2. Hide the percentile until it's ready or when it's 0; never show "Deeper than 0%".
3. Secondary calls to action SHALL use button tokens that pass `make contrast`.

### DF4b Rarity payoff

1. Each tier SHALL have a distinct, escalating payoff: strike count and tempo, shake strength, particles, sound pitch or layering, and the reveal of the reached layer. Tiers 1 to 3 stay short; tiers 4 to 6 add a build-up beat before the final strike and a bigger landing.
2. The rarest tier SHALL add one unique moment no other tier has (for example a slow-motion final strike, a flash of the layer's gem, and a louder reveal).
3. The total dig time budget still holds, and `prefers-reduced-motion` keeps the escalation through sound and text rather than motion.

### DF5 Proof

1. Unit tests: the dig plan gives one depth step per strike, a rising tempo, and total time within budget.
2. Before and after shots and a short screen recording (desktop and mobile) of a tier-1 and a tier-6 dig.
