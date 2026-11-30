# Motion and Strata

Direction: Crayon World (`docs/design/prototypes/dir-2.html`). Kid crayon on lined notebook paper, wobbly, pixel-crayon. All times are milliseconds. Easing names are CSS names. Every animation has a reduced-motion version (section 3 and each section after it).

Global rules:

- Wobble means the redraw jitters at 8 fps (stepped, 125 ms per frame) with 1 to 2 px offsets. It never tweens smoothly.
- Crayon crumbs are 4 to 6 px squares in the layer's colours, 10 to 16 per shatter, with gravity and a 400 to 600 ms life.
- Looping decorations pause when the tab is hidden and when reduced motion is on.
- Constants live in one `motion` config (names in `UPPER_SNAKE_CASE`, for example `DIG_BLOCK_MS`), so the animator and engineer tune the same numbers.

## 1. Strata

Depth is in metres. The core is a rare jackpot. Seven Moonstone rounds (70 m each) give 490 m, and the core starts at 400 m. A typical day lands in layers 3 to 6. Deeper layers get more colours, more decorations, more animated parts and a richer shatter, so each layer feels like a prize.

| #   | Layer       | Depth (m)      | Crayon colour and texture                                                       | Wall decorations                                                         | Animated                                                                                  |
| --- | ----------- | -------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 1   | Sunny Lawn  | 0 to 10        | Bright green scribble on top, yellow-brown below. Short vertical grass strokes. | Daisies, a snail, a lost sock, a pink worm                               | Daisy sway (1600 loop), worm wiggle (700 loop)                                            |
| 2   | Wormy Soil  | 10 to 40       | Warm brown, dense diagonal hatching.                                            | Three worms, tiny roots, a plastic bottle, a bottle cap                  | Worm wiggle, root tip twitch (2400 loop, rare)                                            |
| 3   | Root Tangle | 40 to 80       | Dark brown with orange-brown loop scribbles.                                    | Fat tree roots, an acorn, a soda can, a mole nose peeking out            | Roots creak (3000 loop, 1 px sway), mole nose sniff (once per entry)                      |
| 4   | Junk Drawer | 80 to 130      | Grey-blue with speckles, flat colour blocks.                                    | Flip phone, cassette tape, a single roller skate, a rubber duck, a key   | Flip phone screen blinks (1200 loop), duck bobs (never moves in dark mode, glows instead) |
| 5   | Clay Cellar | 130 to 190     | Terracotta, thick wax strokes with visible streaks.                             | Clay pots, a fossil shell, a trilobite, a tiny treasure chest lid        | Trilobite shiver (once per entry)                                                         |
| 6   | Bone Attic  | 190 to 250     | Cream and lilac, chalk-like dusty fill.                                         | Friendly dinosaur ribs, a big femur, a skull with a smile, a fossil fern | Skull jaw clack (once per entry), dust motes drift (4000 loop)                            |
| 7   | Gem Pocket  | 250 to 310     | Deep indigo with glitter dots.                                                  | Amethyst clusters, teal crystals, a ruby, a diamond                      | Gem twinkle (900 loop, staggered per gem), glitter dots fade in and out                   |
| 8   | Gold Vein   | 310 to 400     | Mustard and gold wax, shiny white highlight strokes.                            | Gold veins, nuggets, a crown, a golden key                               | Gold shine sweep (2200 loop), nugget sparkle (1100 loop)                                  |
| 9   | Candy Core  | 400 and beyond | Hot orange, pink and yellow swirls, glowing outlines.                           | Lava bubbles, lollipop crystals, a giant glowing heart rock              | Lava bubble rise and pop (1400 loop), core heartbeat pulse (1200 loop)                    |

Notes:

- Layer boundaries are drawn as a wavy crayon line, 3 px, in the darker neighbour colour.
- Decorations repeat on a seeded pattern per day, so every player sees the same shaft.
- Layers 1 to 3 have 3 decorations per screen, layers 4 to 6 have 4 and layers 7 to 9 have 5.
- Decorations are drawn in the wall, never in the dig path.

## 2. Rarity tiers

| Tier | Name      | Metres | How obvious | Reveal moment                                                                                                                             | Duration |
| ---- | --------- | ------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 1    | Crumb     | 4      | most common | One small brown puff, a soft "plop"                                                                                                       | 350      |
| 2    | Pebble    | 8      | common      | Two grey puffs and one tiny hop of the tool                                                                                               | 450      |
| 3    | Nugget    | 15     | uncommon    | Yellow ring pops out, 6 sparkle stars                                                                                                     | 600      |
| 4    | Crystal   | 28     | rare        | Teal and pink crystal burst, the badge spins once (360°)                                                                                  | 800      |
| 5    | Relic     | 45     | very rare   | Gold flash on the hole, a banner ribbon unrolls, 16 sparkles                                                                              | 1000     |
| 6    | Moonstone | 70     | rarest      | Fireworks of crayon sparkles: 3 bursts (0, 160, 320) in 5 colours, a screen-wide confetti drizzle and a purple moon glow behind the badge | 1400     |

Each tier gets a badge: a crayon-drawn stamp with the tier name, tilted -4° to 4°. Tier colour: Crumb brown, Pebble grey, Nugget yellow, Crystal teal, Relic gold, Moonstone Kiro purple.

The reveal plays at the end of the dig (section 3) and runs in parallel with the metre counter settling.

Reduced motion: the badge appears with a 150 ms fade at final size. No bursts. Moonstone adds a static sparkle drawing around the badge.

## 3. Dig sequence per round

Trigger: the player taps the submit button ("Bury it: {guess}") at any point while drawing. The drawing shrinks to a thumbnail on the right of the shaft. The shaft column widens (250 ms) so the fall has room.

The dig is a small physics toy drawn on a canvas over the shaft, updated with `requestAnimationFrame` on a fixed step of 1/240 s. The equipped tool from `docs/design/cosmetics.md` drops into a column of crayon blocks, tumbles, bounces and breaks them one by one. Everything is drawn in the Crayon World style: wax fill, hatching in the layer's hatch colour, a 2.6 px dark outline that wobbles at 8 fps. Blocks use the colours of the layer they sit in (section 1). There are no pixel-block textures.

Constants live in the `motion` config: `DIG_STEP`, `DIG_MAX_MS` (2,500), `DIG_GRAVITY` (2,300 units/s², times 1 + 0.14 per tier), `DIG_BOUNCE` (15 units), `DIG_ZOOM` (170 of 300 units wide), `DIG_RM_SLIDE_MS` (320).

### Blocks

The blocks fill the hole from the old floor to the new floor. Rarer answers get more blocks and a faster, bigger fall.

| Tier      | Metres | Blocks | Drop height above the floor |
| --------- | ------ | ------ | --------------------------- |
| Crumb     | 4      | 2      | 104 units                   |
| Pebble    | 8      | 3      | 118 units                   |
| Nugget    | 15     | 4      | 132 units                   |
| Crystal   | 28     | 5      | 146 units                   |
| Relic     | 45     | 6      | 160 units                   |
| Moonstone | 70     | 8      | 174 units                   |

Health per block: 1 hit in Sunny Lawn, 2 in layers 2 to 4, 3 in layers 5 to 9. A special block takes one more hit.

| Special block | Where                                                                          | Look                                     | Burst                                 |
| ------------- | ------------------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------- |
| Junk          | Junk Drawer (half the blocks), sometimes from layer 5 on                       | A small bottle or toy in the wall colour | Grey, red and sky sparkles            |
| Gold vein     | Every block in Gold Vein, sometimes from layer 5 on, the last block of a Relic | Three gold nuggets                       | Gold, pale yellow and white sparkles  |
| Gem           | Every block in Gem Pocket, the last block of a Moonstone                       | A teal crayon diamond                    | Teal, purple, pink and white sparkles |

### Physics beats

| Beat          | What happens                                                                                                                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drop          | The tool starts above the hole, already falling and slowly spinning, and accelerates under gravity                                                                                                                                                                              |
| Hit           | It lands on the top block: the block loses 1 health, shakes for 100 ms, shows the next crack stage and throws 8 crumbs. The view kicks 2.5 to 7 px                                                                                                                              |
| Bounce        | The tool rebounds about 15 units with a random spin and a small sideways push. The hole walls bounce it back                                                                                                                                                                    |
| Crack stages  | Each block shows up to 3 crack lines, one more each time it loses a third of its health                                                                                                                                                                                         |
| Shatter       | At 0 health the block breaks into 6 shards and 12 crumbs, special blocks add 14 sparkles. The view kicks up to 9 px. The tool keeps half its speed and falls on                                                                                                                 |
| Camera        | The view zooms in to 170 units wide and follows the tool, easing 18% a frame toward 40% from the top                                                                                                                                                                            |
| Metre counter | Rolls with the lowest point the tool has reached, from the old total to the new one. A layer swipe plays when the counter crosses a layer                                                                                                                                       |
| Land          | After the last block the tool hits the new floor, bounces at 32% until it rests, turns upright and centres. The view zooms back out (about 300 ms)                                                                                                                              |
| Ending beat   | The tier badge stamps in (section 2) and the drawing pins to the wall                                                                                                                                                                                                           |
| Core break    | Only when the total reaches 400 m: the tool splits into handle and head, which fly apart with gravity and fade over 900 ms, with a core-coloured burst. Each tool's own break look is in `docs/design/cosmetics.md`; the prototype uses the handle-and-head split for all tools |

Crumbs are 3.5 to 6 unit squares in the block's fill and hatch colours with a dark outline, 0.45 to 0.6 s life. Shards are 7 to 14 unit crayon polygons, 0.6 s life. Sparkles are 8-point crayon stars, 0.8 s life.

Budget: the simulation is measured once before it plays. If the fall would take longer than `DIG_MAX_MS`, playback speeds up to fit. A Crumb dig takes about 1.2 s, a Moonstone dig about 2.5 s, plus about 0.5 s for the last crumbs and the zoom-out. The same seed gives the same fall every time.

Skip: a tap anywhere on the dig panel, or "Skip dig", jumps to the end state: the hole is dug, the tool rests on the new floor, the counter shows the total and the badge appears.

Reduced motion:

- No shake, no zoom, no crumbs, shards or sparkles, no tumbling.
- The tool slides straight to the new floor in 320 ms while the hole grows with it.
- The counter steps to the new total and the badge fades in (150).

Fail (timeout, or a submitted guess that is not in the theme): the same canvas drops the tool from 100 units onto the unchanged floor, where it bounces in a grey dust puff. The fail beats in section 4 play on top.

Sound: see section 8.

## 4. Fail feedback

Triggers: the 20 s timer ends before the player submits, or the player submits a guess that fails the check (not in the theme's class list or below `CONFIRM_CONFIDENCE_MIN`). Score for the round is 0 m.

| Beat     | Start | Length | What happens                                                                                        |
| -------- | ----- | ------ | --------------------------------------------------------------------------------------------------- |
| Hold     | 0     | 120    | Everything freezes, drawing stays                                                                   |
| Shake    | 120   | 280    | The screen shakes: amplitude 6 px (4 px on phones), 8 steps, decay to 0, horizontal only            |
| Scribble | 120   | 300    | A red-orange crayon X scribbles over the hole in 3 strokes                                          |
| Bonk     | 200   | 360    | The tool falls toward the hole, hits the grass with a bonk, bounces up 24 px and lands (squash 85%) |
| Copy     | 560   | 200    | The "Nothing dug up" label stamps in under the hole, tilted -3°                                     |
| Dust     | 560   | 400    | A small grey puff and two stars circle the tool's head                                              |
| Settle   | 960   | 240    | The tool slumps and the Next button appears                                                         |

Total about 1,200 ms. Skippable by tap (jump to the end state).

Copy:

- Headline: "Nothing dug up"
- Alternatives (rotate, seeded per round):
  - "Just dirt this time"
  - "The hole stayed empty"
  - "Shovel found a rock"

Sound word: "bonk" (the tool), "bwomp" (the sad trombone sting, short).

There is no "not this?" step and no list of other guesses. The player only ever submits the live top-1 guess, so a wrong guess is handled by the fail beats above.

Reduced motion: no shake, no bonk, no scribble animation. The X fades in (150), the tool sits on the grass, the label fades in. Total 300. The question mark appears static.

## 5. Daily summary after round 7

Layout: a tall vertical shaft on the left (the full dig, like a cut-through of the ground) and totals on the right (stacked on phones, shaft above).

| Part      | Detail                                                                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shaft     | All strata visible to the depth reached, plus 20 m below. A scale with a metre mark every 50 m is drawn as crayon ticks on the left                                                                                  |
| Drawings  | The 7 round drawings sit at their cumulative depths as pinned paper cards (48 px), tilted ±3°. Each has the answer label and tier colour dot. Failed rounds show a grey X card at the same depth as the previous one |
| Total     | A big number: "{n} m" in the crayon display font, with the tier colour of the day's best round                                                                                                                       |
| Rank      | Percentile line, "Deeper than 72% of diggers" (best effort, S8)                                                                                                                                                      |
| Best find | The highest tier answer is marked with a crown tag                                                                                                                                                                   |
| Buttons   | Share, Practice (unranked)                                                                                                                                                                                           |

Sequence (about 3,200 ms, skippable by tap, plays once per day after round 7):

| Beat       | Start | Length | What happens                                                                                                                     |
| ---------- | ----- | ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Camera top | 0     | 300    | Shows the lawn                                                                                                                   |
| Descend    | 300   | 1,800  | The camera slides down the shaft in ease-in-out. A card pops (scale 0.6 to 1, 160) as the camera passes its depth, with a "tick" |
| Total      | 2,100 | 600    | The total counter rolls up from 0                                                                                                |
| Best find  | 2,700 | 300    | The crown tag drops on the best card                                                                                             |
| Buttons    | 3,000 | 200    | Fade in                                                                                                                          |

Reduced motion: the shaft is shown fully at once, cards appear together (150 fade), the total shows without rolling.

Share card (PNG, 1080×1350):

- Top: "OddSketch Daily Dig #{day number}" and the date.
- Middle: the shaft, 7 thumbnails at depths, tier dots.
- Bottom: "{n} m deep" and the layer name reached ("Reached Gold Vein").
- Footer: the game link. No account name unless the player turned it on.
- A grid of 7 tier-coloured squares (like a result strip) goes in the share text so people can compare in chats: "Daily Dig #14 · 187 m · 🟫🟫⬜🟦🟨🟫⬜". The emoji strip is plain text for pasting.
- Light and dark share cards both exist, chosen by the current theme.

## 6. Room fuse (Ghost Rooms)

The fuse is shown by inflation only. A seconds number appears only with reduced motion.

### Centrepiece options

| Option             | Look                                                                     | For                                                                                    | Against                                                                                                |
| ------------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A. Pumpkin balloon | A crayon pumpkin with a string and a green stem, puffs from 100% to 160% | Matches the Halloween theme in both modes, pop reads clearly, easy to read at distance | Less unique                                                                                            |
| B. Puffy ghost     | A white crayon ghost that fattens                                        | Fits "Ghost Rooms"                                                                     | Players are drawn as ghosts, so it can look like a player. White ghost has low contrast on light paper |

Recommendation: A, the pumpkin balloon. It does not confuse players with avatars and reads in both modes.

### Inflation

Scale goes from 1.00 to 1.60 linearly over the fuse length (default 15,000), and the build-up adds up to 0.16 on top in the last third. It follows the server clock (the Durable Object alarm), so late joiners see the correct size.

| State    | Fuse used  | Look                                                           | Motion                                                |
| -------- | ---------- | -------------------------------------------------------------- | ----------------------------------------------------- |
| Calm     | 0 to 40%   | Orange, smiling face                                           | Gentle breathing: ±2% scale, 1,400 loop, string sways |
| Wobbling | 40 to 66%  | Orange, eyes wide                                              | Wobble: ±4° rotation, 600 loop, stepped at 8 fps      |
| Worried  | 66 to 85%  | Orange shifts to red-orange, raised brows, frown               | Build-up starts (below)                               |
| Panicked | 85 to 100% | Red-orange, huge eyes with tiny shaking pupils, wobbling mouth | Build-up peaks (below)                                |
| Pop      | on failure | Burst                                                          | See below                                             |
| Pass     | on submit  | Deflates                                                       | See below                                             |

Build-up over the last third. One frame loop drives it, and `k` runs from 0 at 66% to 1 at 100%:

| Cue          | Value at 66%                  | Value at 100%                   |
| ------------ | ----------------------------- | ------------------------------- |
| Extra swell  | 0                             | +0.16 scale, plus a ±3.5% pulse |
| Wobble       | ±3° at 1.8 Hz                 | ±11° at 7.8 Hz                  |
| Jitter       | ±1 px                         | ±4.5 px                         |
| Outline boil | Re-seeds every 125, scale 3.2 | Re-seeds every 40, scale 9.2    |
| Sweat drops  | 1 flung off every 520         | 2 flung off every 140           |
| Stem         | Rare twitch, ±8°              | Frequent twitch, ±26°           |
| Tick word    | "tik..." every 900, 22 px     | "tik." every 180, 28 px         |

Transforms update at 24 steps a second. Each tick word rises 18 px and fades in 560, with a short blip.

Pop on the holder (the fuse ends before the holder submits, or the holder submits a guess outside the theme). Total 1,800. Everything is drawn on one canvas layer over the page, except the roster card.

| Beat     | Start | Length | What happens                                                                                                                  |
| -------- | ----- | ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Hit-stop | 0     | 120    | The pumpkin freezes and turns white. The page flashes white and a white crayon star outlined in ink sits behind it            |
| Burst    | 120   | 420    | 18 zigzag crayon rays in red-orange, orange and yellow shoot out to 240 px (150 on phones), then retract from the centre      |
| Chunks   | 120   | 1,550  | 10 rind chunks, 26 seeds and the stem fly out with gravity and spin, bounce off the screen edges, then fade over the last 280 |
| "POP!"   | 140   | 1,100  | Brush word 118 px (76 on phones), hatched yellow on pumpkin red, stamps from 2.6× to 0.86×, overshoots to 1.1×, settles at 1× |
| Shake    | 120   | 300    | The page shakes 10 px (5 on phones), decaying, re-picked every 33                                                             |
| Smoke    | 160   | 820    | 7 doodle puffs grow, drift up 50 px and fade                                                                                  |
| Soot     | 330   | 1,470  | The holder's card gets a sooty smudge, the avatar gets spinning spiral eyes, and the card flashes red twice (2 × 100)         |
| Heart    | 330   | 900    | The lost heart pops to 38 px over the card, cracks down the middle, and the two halves fall away with gravity and spin        |
| Next     | 1,350 | 450    | A fresh small pumpkin floats in to the next player with hearts, with a slight overshoot                                       |

Reduced motion: no shake, flash, particles, tick words or build-up loop. The pumpkin swaps to a static "popped" doodle (flat pumpkin, X eyes), the lost heart fades in 300, the soot appears without spinning, and the next holder takes over after 1,200 with no float.

Pass (the holder submits a guess in the theme with "Pass it: {guess}"): the pumpkin deflates in 300 (scale to 1.0 with a wobble), a "pfft" is heard, then it hops to the next holder in 400 (arc, ease-in-out) and restarts the fuse at the (shrunk) length.

### "Your turn!"

For the holder:

- A full-width banner stamps in from the top: "Your turn!" in the display crayon font, 56 px, tilted -3°. It slides in over 200 and stays for 900, then shrinks into the corner.
- The canvas border turns into a thick pulsing crayon frame (the tier-orange in dark mode, the purple in light mode, 4 px, pulse 800 loop).
- The pumpkin hops onto the holder's side.
- The prompt appears with a pencil-underline wipe (300).
- The device vibrates for 60 ms if supported.
- The sound is "ta-DA!" (SFX 8).

For spectators:

- The holder's avatar has a big crayon arrow and a pencil cursor above it, wobbling at 600 loop.
- The holder's name is in a speech bubble above the canvas: "{name} is drawing".
- All other avatars are dimmed 70%.
- The pumpkin sits beside the canvas on desktop and on the canvas's top-right corner on phones, so it never pushes the canvas down.
- Spectators see the live top-1 guess in a label below the canvas.

Reduced motion: the banner fades in and out (150, stays 900), the frame is static and thick (no pulse), the arrow does not wobble, no vibration unless the system allows it. A seconds number appears beside the pumpkin (large, 32 px, ticks down each second) and replaces nothing else. The pumpkin does not inflate smoothly; it steps size every 10% (instant).

### Hearts

| Event              | Start | Length | What happens                                                                                                                                         |
| ------------------ | ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heart lost         | 0     | 700    | The heart cracks in two (200), halves drop with a bounce (300), they fade to a grey outline (200). The avatar flashes red twice (2 × 100).           |
| Heart gained       | 0     | 800    | A new heart draws itself with a crayon stroke (300), pops to 120% (150), settles to 100% (150), with 4 pink sparkles (200). The avatar bounces once. |
| Last heart warning | loop  | 1,000  | The last heart beats slowly (scale 1 to 1.12)                                                                                                        |
| Eliminated         | 0     | 900    | The avatar fades to a ghost (opacity 50%), floats up 12 px and bobs. A "BOO" bubble pops, and the avatar moves to the sidelines row                  |

Reduced motion: heart lost or gained swaps the icon with a 150 fade, no sparkles, no cracks.

### Winner

| Beat      | Start | Length | What happens                                                         |
| --------- | ----- | ------ | -------------------------------------------------------------------- |
| Hush      | 0     | 300    | Everything else dims 50%                                             |
| Spotlight | 300   | 400    | A crayon spotlight circle draws on the winner, in the theme's accent |
| Crown     | 700   | 300    | A paper crown drops on the winner's head and bounces                 |
| Confetti  | 700   | 2,000  | Crayon confetti rains (40 pieces, 5 colours)                         |
| Label     | 1,000 | 300    | "Last ghost standing!" stamps in                                     |
| Buttons   | 1,600 | 200    | Rematch, Leave appear                                                |

Reduced motion: the dim, the crown and the label appear at once, no confetti, a static spotlight.

## 7. Theme notes

| Element               | Light (daylight paper)                                                               | Dark (crayon Halloween night)                                                    |
| --------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Paper                 | Cream notebook paper with blue lines                                                 | Navy-black paper with faint purple lines                                         |
| Strata                | Full-saturation crayon colours, soft shadows                                         | Same hues darkened 25%, with a thin orange or purple outline glow on decorations |
| Decorations that glow | None. They twinkle by scale                                                          | Gems, gold, lava, phone screen and core glow (outer glow 6 px, 40%)              |
| Crumbs                | Layer colours                                                                        | Layer colours plus 2 light sparkles per shatter                                  |
| Tool                  | Normal crayon colours                                                                | Brighter outlines (white edge, 1 px)                                             |
| Tier badges           | Dark outline, paper fill                                                             | Light outline, dark fill, tier colour glow on Relic and Moonstone                |
| Fail                  | Red-orange X, grey dust                                                              | Orange X with a purple dust puff                                                 |
| Share card            | Light paper                                                                          | Dark paper, glowing shaft                                                        |
| Summary               | Daylight-lit shaft                                                                   | Shaft lit by a little lantern at the camera                                      |
| Pumpkin               | Orange pumpkin with a darker outline                                                 | Glowing pumpkin (inner light), carved smile, the sweat drops are blue-white      |
| Pop                   | Orange scribble on paper                                                             | Orange and purple scribble and a spark ring                                      |
| "Your turn!"          | Purple frame and banner                                                              | Orange frame and banner with a purple shadow                                     |
| Winner                | Gold crown, paper confetti                                                           | Gold crown, glowing confetti                                                     |
| Moonstone             | Purple fireworks on a pale sky                                                       | Purple and orange fireworks with a full-screen glow                              |
| Auto                  | Follows the system. Switching mid-animation applies at the next beat, never mid-beat |                                                                                  |

Contrast: every label that appears on a layer colour has a 4.5:1 paper-coloured plate behind it (`make contrast` rules apply). Colours come from tokens, never raw hex.

## 8. Sound words

One line per event. Short sounds, under 600 ms unless noted. All respect the mute switch.

| Event                            | Sound word                                 |
| -------------------------------- | ------------------------------------------ |
| Tool drop on block               | "thud"                                     |
| Crack 1, 2, 3                    | "tick", "tack", "crrk" (rising pitch)      |
| Block shatter                    | "crunch" with a crayon-snap                |
| Layer swipe                      | "swish"                                    |
| Metre counter tick               | "tk" (very quiet, every 4th digit)         |
| Tier Crumb                       | "plop"                                     |
| Tier Pebble                      | "plip-plop"                                |
| Tier Nugget                      | "ding"                                     |
| Tier Crystal                     | "ting-a-ling"                              |
| Tier Relic                       | "ta-ra!" (fanfare of 2 notes)              |
| Tier Moonstone                   | "KA-BOOM, sparkle-sparkle" (1,200)         |
| Core break                       | "sproing-crack"                            |
| Skip tap                         | "thunk"                                    |
| Fail                             | "bonk" and "bwomp"                         |
| Submit button                    | "scribble-stamp"                           |
| Drawing stroke (optional, quiet) | "scritch"                                  |
| Summary card pop                 | "tick"                                     |
| Summary total                    | "cha-ching" (soft)                         |
| Fuse calm                        | silent                                     |
| Fuse wobbling                    | "creak" every 1,200                        |
| Fuse sweating                    | "tss-tss" (hiss), speeding up to every 400 |
| Pumpkin pop                      | "POP-splat"                                |
| Pumpkin pass                     | "pfft" and "hop"                           |
| Your turn                        | "ta-DA!"                                   |
| Heart lost                       | "crack-pling"                              |
| Heart gained                     | "bloop-ding"                               |
| Eliminated                       | "boo-ooo" (falling)                        |
| Winner                           | "yay!" crowd and a short jingle (1,400)    |
| Mute toggle                      | "blip"                                     |

Reduced motion does not mute sound. Players mute with the switch only.
