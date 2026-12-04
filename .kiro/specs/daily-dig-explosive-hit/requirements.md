# Daily Dig: explosive hits (requirements)

## Intent

Each dig hit should feel explosive: a hit-stop, a shake, a dirt fountain and a dust puff; hits build up; a new layer cracks open with a boom; the gem sparkles; and the red flash during hits is gone.

## Requirements

- **R1 Hit-stop.** On each hit the tool holds its contact pose for 60 ms, then the burst plays. The dig's total time (plan.durationMs) and when hits land do not change.
- **R2 Shake.** On each hit the shaft view shakes, down first, fading out within 220 ms. Base peak 4 px, scaled by R5.
- **R3 Dirt fountain.** Each hit throws 25-35 chunks, 6-14 px, in the current layer's colour (stratumFill), that fly up, arc, then fall below the dig face while fading, all within 700 ms. (Today: 10-16 bits, 5-10 px, 500 ms.) Same seed + hit gives the same chunks.
- **R4 Dust puff.** Each hit shows one light ring and 3 dust clouds that roll out sideways, gone within 400 ms.
- **R5 Build-up.** Hit k of n scales chunk count, chunk spread and shake from x1.0 (k=1) to x1.5 (k=n), linearly; the last hit gets a further x1.3. A dig of 1 hit uses x1.0 x1.3.
- **R6 Layer break.** When the dig crosses into a new layer: jagged crack lines draw across the border then fade (replacing today's flat LayerCrack line), 6-10 rocks in the new layer's colour blast out, and a deep boom plays instead of today's clink. The layer name pop stays.
- **R7 Gem.** When the tier gem pops, a 4-note rising sparkle plays; higher tiers start on a higher note (tier 0 at about 1568 Hz up to tier 5 about one octave higher). It replaces today's single ding.
- **R8 Hit sound.** Each hit plays a crunch (short filtered noise burst) with a low thump under it, made in code with Web Audio, no files. Each tool voice keeps its own flavour (scoop/pick/drill/hammer/truck shift filter and thump pitch); the duck keeps a quack-like tone on top. Pitch rises about 6% per hit (hit k: x1.06^(k-1)), capped at x1.5.
- **R9 No red flash.** During any hit, shake, jolt or camera move, no ShaftView background colour shows at any edge on any frame. Cause today: ShaftView's background is stratumFill(9) and the 6 px jolt moves only the ground (joltRef) while the sky stays, opening a gap at the top of the shaft.
- **R10 Safety.** Reduced motion = no hit-stop, shake, flash, fountain, puff or rock blast (sound still plays, as today). A skip stops all hit effects (as today). Animate transform and opacity only. Effect layers are aria-hidden and pointer-events none. Sound stays off by default; the speaker button and use-sound-setting are unchanged. The shaft, tool and layer look otherwise stay the same; the fail beat (shake + bonk), the end screen and dig timing do not change.
