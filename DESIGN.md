# Design

Baseline for every OddSketch screen. The look is Crayon World: a kid draws the whole game in crayon on lined notebook paper.

Sources: the decisions log (S47) in [GAME_DESIGN.md](GAME_DESIGN.md); items in section 11; animation in section 12.

## 1. Direction

| Item      | Choice                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| Direction | Crayon World. The owner picked it on 2026-11-30                                                                  |
| Liked     | Layouts that recompose per viewport, a page you can scribble on, rudimentary cute crayon drawing                 |
| Themes    | Light, Dark, Auto. Auto follows `prefers-color-scheme` and is the default. A three-way toggle sits in the header |
| Light     | Daylight paper: cream notebook page, blue rules, red margin line                                                 |
| Dark      | Crayon night: warm charcoal paper, cream ink, pumpkin orange; Kiro purple for accents only                       |
| Tabs      | Daily, Draw (Doodle Requests), Multiplayer, Shop, Profile. There is no Results tab; results show inline in Daily |

## 2. Palette and tokens

Hex values below are the design source. `packages/shared/tokens.ts` stores `oklch()` values, so convert when the tokens are added. Existing token names are reused where the meaning matches. Names marked new need a token entry. Do not edit `tokens.ts` from this document.

### Surfaces and text

| Role                      | Token                 | Light     | Dark      |
| ------------------------- | --------------------- | --------- | --------- |
| Page paper                | `background`          | `#FCF6E4` | `#1E1B22` |
| Paper rules               | `paper-line` (new)    | `#C9DCEF` | `#2E2A33` |
| Margin line               | `paper-margin` (new)  | `#EFB3B3` | `#4A3036` |
| Body text                 | `foreground`          | `#241D38` | `#F3EDE4` |
| Sticker card              | `card`                | `#FFFDF6` | `#29252E` |
| Card text                 | `card-foreground`     | `#241D38` | `#F3EDE4` |
| Second panel, hover wash  | `secondary`, `accent` | `#F4ECD4` | `#332E39` |
| Secondary text            | `muted-foreground`    | `#4D4566` | `#CBC2B6` |
| Outline and hard shadow   | `border`              | `#241D38` | `#B8AE9F` |
| Hard shadow only          | `shadow` (new)        | `#241D38` | `#0D0B0F` |
| Art chip behind cosmetics | `chip` (new)          | `#F4ECD4` | `#FBF3DC` |

### Action and brand

| Role                                              | Token                    | Light     | Dark      |
| ------------------------------------------------- | ------------------------ | --------- | --------- |
| Primary button                                    | `primary`                | `#F6C62F` | `#FF9A2E` |
| Primary button text                               | `primary-foreground`     | `#241D38` | `#1E1B22` |
| Kiro purple fill (selected chip, focus ring base) | `brand-purple` (new)     | `#9046FF` | `#9046FF` |
| Purple text and links                             | `brand-purple-ink` (new) | `#5E22C2` | `#CDB0FF` |
| Focus ring                                        | `ring`                   | `#5E22C2` | `#CDB0FF` |
| Pumpkin                                           | `pumpkin` (new)          | `#F28C28` | `#FF9A2E` |
| Pumpkin hot (fuse sweating)                       | `pumpkin-hot` (new)      | `#E5452B` | `#FF5A3C` |
| Pumpkin text                                      | `pumpkin-ink` (new)      | `#9A3F04` | `#FFB45E` |
| Fail text                                         | `error`, `destructive`   | `#B3261E` | `#FF948A` |
| Success text                                      | `success`                | `#1B6F36` | `#8FE3A7` |

### Mode accents

Each mode keeps one accent in both themes: the tape and icon chip on the home sign, the mode tape, the tab underline, the phone tab icon and the mode's primary button.

| Role            | Token                                            | Fill      | Text on fill |
| --------------- | ------------------------------------------------ | --------- | ------------ |
| Daily Dig       | `mode-daily`, `mode-daily-ink` (new)             | `#F7D23E` | `#241D38`    |
| Ghost Rooms     | `mode-multiplayer`, `mode-multiplayer-ink` (new) | `#9046FF` | `#FFFFFF`    |
| Doodle Requests | `mode-draw`, `mode-draw-ink` (new)               | `#F58FB9` | `#241D38`    |

### World and tiers

| Role                               | Token                                | Light                | Dark                 |
| ---------------------------------- | ------------------------------------ | -------------------- | -------------------- |
| Sky                                | `sky-scene` (new)                    | `#BFE6FA`            | `#262532`            |
| Dug hole                           | `hole` (new)                         | `#4A3A30`            | `#0D0B0F`            |
| Layer 1 Sunny Lawn, fill and hatch | `stratum-1`, `stratum-hatch-1` (new) | `#98D65A`, `#5FAE2E` | `#4F7F31`, `#3A5F23` |
| Layer 2 Wormy Soil                 | `stratum-2`                          | `#B07A45`, `#8A5A2C` | `#7C5430`, `#5C3A1F` |
| Layer 3 Root Tangle                | `stratum-3`                          | `#8A5636`, `#C4793A` | `#5F3B26`, `#8C5429` |
| Layer 4 Junk Drawer                | `stratum-4`                          | `#8FA1B8`, `#6F829C` | `#56677C`, `#3F4D5F` |
| Layer 5 Clay Cellar                | `stratum-5`                          | `#D98A5F`, `#B8643A` | `#96603F`, `#75462A` |
| Layer 6 Bone Attic                 | `stratum-6`                          | `#DCD2EA`, `#B7A9D4` | `#8F86A8`, `#6D6488` |
| Layer 7 Gem Pocket                 | `stratum-7`                          | `#4B3F9E`, `#7A6AD6` | `#2F2A6B`, `#4C42A8` |
| Layer 8 Gold Vein                  | `stratum-8`                          | `#E0B030`, `#F5DC7A` | `#A98420`, `#C9A640` |
| Layer 9 Candy Core                 | `stratum-9`                          | `#FF7A45`, `#FF4FA0` | `#CC5530`, `#CC3A80` |
| Tier 1 Crumb                       | `tier-1` (new)                       | `#8A5A3A`            | same                 |
| Tier 2 Pebble                      | `tier-2`                             | `#7E8497`            | same                 |
| Tier 3 Nugget                      | `tier-3`                             | `#F2C230`            | same                 |
| Tier 4 Crystal                     | `tier-4`                             | `#19B5C4`            | same                 |
| Tier 5 Relic                       | `tier-5`                             | `#E09A1A`            | same                 |
| Tier 6 Moonstone                   | `tier-6`                             | `#9046FF`            | same                 |

The drawing palette is fixed in both themes and is not a token set: `#1B1B1B #7A7A7A #FFFFFF #E53935 #FB8C00 #FDD835 #9CCC65 #2E7D32 #00ACC1 #4FC3F7 #1E53C8 #9046FF #F48FB1 #795548 #D7B98E #A31545`. The canvas paper is `#FFFAF0` in both themes. Gold `#F5C542` is reserved for sponsor items.

### Home world

The home hill, river, road, notice board and houses. House colours come from the drawing palette and stay the same in both themes.

| Role                      | Token              | Light     | Dark      |
| ------------------------- | ------------------ | --------- | --------- |
| Far hill                  | `hill-far`         | `#86C455` | `#2C3B2B` |
| Far hill grass            | `hill-far-hatch`   | `#5F9E35` | `#3D5239` |
| Back hill                 | `hill-back`        | `#5A9E31` | `#29501F` |
| Back hill grass           | `hill-back-hatch`  | `#3F7A1F` | `#1B3A14` |
| Back hill speckle         | `hill-back-dot`    | `#CFEAA6` | `#8FA77C` |
| Front hill                | `hill-front`       | `#A6DC66` | `#4C7D31` |
| Front hill grass          | `hill-front-hatch` | `#6FAE35` | `#33591F` |
| Front hill speckle        | `hill-front-dot`   | `#F3FFD9` | `#C9D8A6` |
| River                     | `river`            | `#5CC8F5` | `#3B6A8A` |
| River ripple              | `river-highlight`  | `#E8F8FF` | `#A8C9DD` |
| Dirt road                 | `road`             | `#D7B98E` | same      |
| Road ruts                 | `road-rut`         | `#B08A5C` | same      |
| Cork board                | `cork`             | `#DCAE74` | `#7A5634` |
| Posts and board frame     | `pole`             | `#A0612F` | same      |
| Lit window                | `window`           | `#FFD84A` | `#FFCF3D` |
| House white, ghost, cloud | `house-white`      | `#FFFFFF` | same      |
| House red, kite           | `house-red`        | `#E53935` | same      |
| House blue                | `house-blue`       | `#1E53C8` | same      |
| House green               | `house-green`      | `#2E7D32` | same      |
| House peach               | `house-peach`      | `#FFE0B2` | same      |
| House wine                | `house-wine`       | `#A31545` | same      |
| House lilac               | `house-lilac`      | `#E0C8FF` | same      |
| House lemon, moon         | `house-lemon`      | `#FFF59D` | same      |
| House sky                 | `house-sky`        | `#BDE6F7` | same      |

### Rarity tags

Rarity tags keep the same pastel fill and dark text in both themes.

| Role                 | Token                 | Light     | Dark |
| -------------------- | --------------------- | --------- | ---- |
| Common tag           | `rarity-common`       | `#E8DCC4` | same |
| Rare tag             | `rarity-rare`         | `#BDE6F7` | same |
| Epic tag             | `rarity-epic`         | `#E0C8FF` | same |
| Limited tag          | `rarity-limited`      | `#FFCEDC` | same |
| Unobtainable tag     | `rarity-unobtainable` | `#FDC9C4` | same |
| Text on a rarity tag | `rarity-ink`          | `#241D38` | same |

Rarity edges are the 4 px card borders and the pill borders in the shop. They differ by theme.

| Role              | Token                      | Light     | Dark      |
| ----------------- | -------------------------- | --------- | --------- |
| Common edge       | `rarity-common-edge`       | `#6B727E` | `#9DA5B1` |
| Rare edge         | `rarity-rare-edge`         | `#026FD7` | `#59A0F9` |
| Epic edge         | `rarity-epic-edge`         | `#7544CD` | `#A787F6` |
| Limited edge      | `rarity-limited-edge`      | `#D42975` | `#F771A0` |
| Unobtainable edge | `rarity-unobtainable-edge` | `#8D1A1E` | `#DA534F` |

### Named extras

| Token                     | Value (both themes) | Use                                    |
| ------------------------- | ------------------- | -------------------------------------- |
| `wood`                    | `#E9C48F`           | Room signpost planks                   |
| `wood-ink`                | `#241D38`           | Text on `wood` (9.75:1)                |
| `sponsor-gold`            | `#F5C542`           | Sponsor items only                     |
| `brand-purple-foreground` | `#FFFFFF`           | White text on the purple chip (4.66:1) |

### Scribble crayons

The home scribble layer gives each new stroke the next of these five crayons, in order.

| Role     | Token              | Light     | Dark      |
| -------- | ------------------ | --------- | --------- |
| Crayon 1 | `scribble-1` (new) | `#9046FF` | `#FF9A2E` |
| Crayon 2 | `scribble-2` (new) | `#F48FB1` | `#F48FB1` |
| Crayon 3 | `scribble-3` (new) | `#1E8FD0` | `#4FC3F7` |
| Crayon 4 | `scribble-4` (new) | `#4A9A1C` | `#9CCC65` |
| Crayon 5 | `scribble-5` (new) | `#E0701A` | `#CDB0FF` |

### Share targets

The share sheet draws each app's mark in white on its brand fill. WhatsApp uses a deeper green than its logo so the white mark keeps 3:1 (3.10). Telegram is 3.02, Facebook 4.82, Instagram 4.73.

| Role                 | Token                   | Light     | Dark |
| -------------------- | ----------------------- | --------- | ---- |
| WhatsApp tile        | `share-whatsapp` (new)  | `#1DA851` | same |
| Telegram tile        | `share-telegram` (new)  | `#229ED9` | same |
| Facebook tile        | `share-facebook` (new)  | `#0866FF` | same |
| X tile               | `share-x` (new)         | `#000000` | same |
| Instagram tile       | `share-instagram` (new) | `#D62976` | same |
| Mark on a share tile | `share-ink` (new)       | `#FFFFFF` | same |

### Contrast, computed from the hex values above

| Pair                                         | Light | Dark  | Need |
| -------------------------------------------- | ----- | ----- | ---- |
| Body text on paper                           | 14.87 | 14.61 | 4.5  |
| Body text on card                            | 15.78 | 12.90 | 4.5  |
| Body text on second panel                    | 13.61 | 11.35 | 4.5  |
| Secondary text on paper                      | 8.24  | 9.66  | 4.5  |
| Secondary text on card                       | 8.75  | 8.53  | 4.5  |
| Secondary text on second panel               | 7.54  | 7.50  | 4.5  |
| Primary button text on button                | 9.97  | 8.03  | 4.5  |
| White text on purple chip                    | 4.66  | 4.66  | 4.5  |
| `mode-daily-ink` on `mode-daily`             | 10.89 | 10.89 | 4.5  |
| `mode-multiplayer-ink` on `mode-multiplayer` | 4.66  | 4.66  | 4.5  |
| `mode-draw-ink` on `mode-draw`               | 7.27  | 7.27  | 4.5  |
| Purple text on card                          | 8.31  | 8.04  | 4.5  |
| Fail text on card                            | 6.42  | 7.05  | 4.5  |
| Success text on card                         | 6.12  | 9.81  | 4.5  |
| Pumpkin text on card                         | 6.69  | 8.54  | 4.5  |
| Warning text on paper                        | 6.30  | 9.67  | 4.5  |
| Outline on card                              | 15.78 | 6.86  | 3    |

Text drawn on a stratum or grass colour sits on a plate in `card`, never directly on the layer. On home this covers every mode sign, room tag, the dig tag and the reward tag. The planks on the room signpost use wood `#E9C48F` with `#241D38` text (9.75:1) in both themes.

## 3. Type

| Use                          | Font          | Size                                                                  | Notes                                              |
| ---------------------------- | ------------- | --------------------------------------------------------------------- | -------------------------------------------------- |
| Display and headings         | Caveat Brush  | 44 px page title, 30 px section, 24 px card title, 60 px "Your turn!" | Never below 22 px. Fallback `Segoe Print`, cursive |
| Body and labels              | Shantell Sans | 16 px body, 14 px small (desktop only), 12 px minimum label           | 12 px only for tags and tab labels                 |
| Numbers, timer, guess bubble | Pixelify Sans | 18 to 84 px                                                           | Metre counter, points, timer, "Ghost says"         |

Loaded from Google Fonts with `display=swap`. Under 700 px every body line is 16 px, including small secondary copy, chat, round lists and item descriptions. Only tags, tab labels and caption labels stay at 12 to 14 px.

## 4. Spacing and layout

Spacing steps are 4, 8, 12, 16, 20, 24 px. Cards use a 3 px outline and a hard offset shadow of 4 by 5 px with no blur. Corner radii differ per corner so edges look hand-cut.

| Viewport       | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1180 px and up | Three columns that fit the screen height. Daily: shaft 340, stage, side list 300. Draw: requests 320, canvas, vote and billboard 320. Multiplayer: roster 250, arena, chat 280                                                                                                                                                                                                                                                                                                                                                                              |
| 700 to 1179 px | Two columns. The side column and chat hide. Draw puts vote and billboard under the canvas                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Under 700 px   | One column. A bottom tab bar (68 px) replaces the header tabs. The header keeps the brand and the account button; the theme switch lives in the account menu under 1180 px. Draw shows one of four panes (Requests, Draw, Vote, Billboard) chosen by chips. Daily shows a mini depth bar while drawing and the full shaft during dig and summary. While a round runs, the round bar, the open "Things that count" chips, the canvas, the submit button and the toolbar fit above the tab bar, and the canvas takes the height left over                     |
| All            | No horizontal scroll. The page may scroll vertically on phone. Desktop game screens do not scroll                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Full screen    | Every screen uses the whole viewport. Home is a landscape that fills the screen at every size; at 1180 px and up it fits the height with no scroll, and the hill, grass and sky reach every edge. Daily, Draw and Multiplayer fill width and height with their side columns at fixed widths and the stage taking the rest. Shop grids fill the width. Profile stretches to the screen height, and its "Last 7 digs" chart grows to fill it. Text blocks stay under about 60 characters a line (mode signs 46, notes 48). Check 1440 by 900 and 1920 by 1080 |

The drawing canvas is 320 by 240 logical pixels at 4:3, scaled with nearest-neighbour to the largest box that fits. On phone it is the full content width.

The whole page takes scribbles: drag on empty paper to draw in crayon. Strokes fade after about 12 seconds. On touch, scribbling is off where the page scrolls.

## 5. Components

| Component       | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sticker card    | `card` fill, 3 px `border`, wobbly radii, hard shadow. Alternate panels use `secondary`. Dashed outline marks house cards and notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Button          | 48 px tall, Caveat Brush 24 px, `primary` fill. Hover lifts and tilts 0.6 degrees. Press collapses the shadow. Disabled is dashed on `secondary`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Chip            | 44 px tall, pill with uneven corners. Selected is `brand-purple` with white text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Tag             | 24 px tall, 12 px bold. Rarity tags use fixed pastel fills with dark text in both themes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Toolbar         | 16 swatches (44 px targets on phone), then Thin, Thick, Eraser, Undo, Clear. On phone the swatches share one row, each 44 px tall and at least 24 px wide, and the tools are five equal icon buttons with 12 px labels                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Guess bubble    | Speech bubble under the canvas, Pixelify Sans 20 px, "Ghost says: **pizza**". It shows the live top-1 label only and is hidden while the canvas is empty. Watchers in a room see it too. In Daily under 700 px it hides, since the submit button names the guess                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Submit button   | Sits right next to the guess bubble and is always there while drawing. It submits the current top-1 guess at once: "Bury it: pizza" in Daily, "Pass it: bicycle" for the room holder. With an empty canvas it is disabled and reads "Draw something". There is no time-up confirm, no "not this?" and no list of other guesses. A guess outside the theme can be submitted and fails the round. If the timer ends first, the round fails                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Round bar       | "Round 3 of 7", seven pips (tier colour when done, cross on fail, ringed when current), prompt, timer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Shaft           | Cut-through of nine strata with side decorations, a 52 unit wide hole, pinned drawing cards, 50 m ticks, a layer label plate. Cards pin to the right wall for odd rounds and the left wall for even rounds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Fuse balloon    | Crayon pumpkin with its own canvas overlay for effects. On desktop it sits in a 210 px lane left of the canvas (150 px under 1180 px). On phone it is 52 px wide and hangs over the canvas top-right corner. Scale runs 1.0 to 1.6 with fuse time, plus up to 0.16 in the last third. Faces: calm, wide-eyed, worried, panicked. In the last third it swells, shakes harder, sweats drops off, twitches its stem and shows faster "tik" words. It pops when the fuse ends without a pass or when the holder passes a guess outside the theme: hit-stop flash, scribble burst, chunks and seeds, a "POP!" stamp, then soot, spiral eyes and a cracked heart on the holder card                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Turn banner     | Holder: "Your turn!" in 60 px brush text, stamped and tilted, with a pulsing purple frame on the canvas. Spectator: "Name is drawing" bubble, an arrow on the holder, other avatars dimmed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Cosmetic card   | Art on a `chip`, name, rarity tag, one line of copy, price or status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Shop buy panel  | The selected item, its price and Redeem or Equip are always in view. Desktop: the "Try it on" panel is sticky beside the grid. Phone: a fixed buy bar sits 8 px above the tab bar with a 52 px thumbnail, the name (two lines at most), the price or status and one button (Redeem, Equip, Equipped, Need more, Sponsor SGD X). It updates on every tap. When a sponsor tier card is mostly in view, the bar shows that tier with "Sponsor SGD X". The grid has bottom padding for the bar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Room phone view | The holder's canvas, live guess and "Pass it" fit in 375 by 812 without scrolling: a one-row roster strip (30 px avatars, short names, 12 px hearts), a one-line "Your turn!" bar, the guess bubble and "Pass it" side by side, and room chat behind a "Chat" button that opens a sheet above the tab bar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Sponsor strip   | Gold-outlined section with three tier cards that each show the item the tier grants. Copy is warm and plain, with no pressure                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| House card      | Dashed card in a billboard slot: "The billboard keeps OddSketch free. Supporters get an exclusive cosmetic." Its button reads "See supporter gifts" and opens the Shop sponsor section                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Mode tape       | Washi-tape label for a mode on the Daily, Draw and Multiplayer screens: icon, Caveat Brush 28 px (22 px on phone), tilted 2 degrees, filled with the mode accent token (`mode-daily`, `mode-multiplayer`, `mode-draw`) and its `-ink` text token, in both themes. The matching tab underline and phone tab icon use the same token                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Home world      | Home (`#home`) is a landscape of layered rolling hills drawn across the whole screen under a notebook-paper sky with sun or moon, clouds and a kite. A script draws one SVG under the places, back to front: a far hill, a darker back hill, a blue river band, then a lighter front hill whose crest meets the art of each place. Every hill has a thick dark crayon outline and grass speckles, the front hill has tufts and flowers, and a dirt path runs down from the houses. Light uses greens (back `#5A9E31`, front `#A6DC66`, far `#86C455`) and river `#5CC8F5`. Dark uses night greens (back `#29501F`, front `#4C7D31`, far `#2C3B2B`), a slate-blue river `#3B6A8A` and small pumpkins on the hills. Empty sky and grass take scribbles anywhere. Under 1180 px the places stack, each on its own back hill and front hill of the same ground, and the phone scrolls as one world. Each mode is a place with a mode sign. Daily Dig is a dig site on the front hill: the hole with a dirt rim, the small dirt mound, the player's ghost holding the equipped tool, a dig tag on a stake (round, pips, depth and layer, reset countdown) and the big "Continue round 3" button. Nothing is cut away under the hole. Ghost Rooms is a village with one doodle house per live public room, up to 20, ordered by `sortRoomCards` (open, then mid-match, then full). A deterministic layout function (`layoutVillage`) places every plot for each count and width, so the same input always gives the same positions. 0 rooms: an empty fenced plot with a "For sale: Build a room" sign that links to Create room. 1 to 6: one row of houses along the front hill, every house tagged on strings at two levels. 7 to 20: rows of smaller houses behind the front row (4 to 7 columns by width), each with a plank sign in front of its door showing its two-line clamped name and state ("N of M · Join", "Playing · Watch" or "Full"). Labels never overlap and no nearer house covers a label. Under 1180 px every room lists as a tag in a two-column grid (one column under 360 px) with no "See all" cap, over up to 6 decorative houses. Open and mid-match rooms link to `/rooms/<code>` with accessible names "<Room_Name>, N of M players, open. Join" and "<Room_Name>, N of M players, playing. Watch"; full rooms are non-interactive text read as "<Room_Name>, N of M players, full". A signpost on the grass below carries "Create room" and "Join by code", with "Quick join" beside it. The Demo controls have a "Rooms on the hill" row (0, 1, 3, 6, 9, 12, 16, 20). Doodle Requests is a cork notice board on legs: the pinned request (requester shown small, the description, end time), its optional reference picture as a pinned photo, and the drawing that is up on the board now. Below it sit the reward tag and "Draw it" and "Vote on drawings". Desktop: three places side by side, the village on the highest crest |
| Label tag       | One light label style for the mode signs, room tags and the dig tag: `card` fill, 2.5 px `border`, corners 6 and 12 px, a 2 by 3 px hard shadow, tilted about 1 degree. A mode sign adds a strip of tape and an icon chip in the mode accent, a Caveat Brush 32 px title (28 px on phone), one 17 px line (16 px on phone) and the facts. Room tags hang from a string and alternate high and low so neighbours never overlap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Request card    | Draw tab and home board. "Requested by" and the fictional requester in small text, the description in 16 px bold (required, one sentence), an optional reference picture as a 96 px pinned photo, the cosmetic reward and "Draw it". Player copy on home and the Draw tab never says ad, advert, sponsor, brand or bounty                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Mode header     | First row of the Daily, Draw and Multiplayer screens: the mode tape, a short line (for example "Solo · new dig in 07:42:10") and a link back to home ("All modes" or "Leave room")                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Toast           | Bottom centre, 14 px bold (16 px on phone), 2 second life                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Art style: SVG with a 1.7 to 2.2 px dark outline, flat wax-colour fills, no gradients. A displacement filter wobbles outlines and re-seeds at 8 fps.

## 6. Motion

Full timings, beats and reduced-motion variants are in section 12 below. Do not copy them here.

| Rule            | Value                                                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wobble          | Stepped at 8 fps (125 ms), never a smooth tween                                                                                                                                                                                             |
| Dig             | Falling tool: it drops into a column of crayon blocks, bounces and spins with gravity, cracks each block over 1 to 4 hits and falls through. Under 2.5 s plus a short settle. Tap skips                                                     |
| Fail            | 280 ms shake, scribble X, "Nothing dug up" plate                                                                                                                                                                                            |
| Fuse            | Linear inflation over the fuse time with a build-up in the last third; a 1.8 s pop on failure; seconds shown only with reduced motion                                                                                                       |
| Hover and press | 100 to 120 ms                                                                                                                                                                                                                               |
| Theme switch    | 200 ms cross-fade of the whole page via the View Transitions API (`changeThemeWithFade` in `src/shared/components/theme-choice.ts`, `::view-transition` rules in `src/styles/globals.css`). Instant under reduced motion or without the API |
| Reduced motion  | No shake, crumbs, confetti, wobble or ambient loops. States cross-fade. The fuse shows a seconds number and steps size every 10 percent                                                                                                     |

## 7. Sound mood

Short, dry and toy-like: crayon scratches, wooden taps, paper pops. Nothing over 600 ms except the Moonstone reveal. Sound is on by default with a visible mute switch. Reduced motion does not mute. The word list per event is in section 12, part 8.

## 8. Accessibility

| Rule           | Detail                                                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Contrast       | Body text 4.5:1 or more in both themes (table in section 2). Run `make contrast` after adding tokens                                |
| Tap targets    | 44 px minimum on phone for buttons, swatches and tabs                                                                               |
| Keyboard       | Every control is a real button or link. Focus shows a 3 px dashed `ring` outline. The theme toggle is a radio group with arrow keys |
| Names          | Icon buttons carry `aria-label`. The canvas has a label. Pips and hearts have text alternatives                                     |
| Reduced motion | Honour `prefers-reduced-motion` as in section 6                                                                                     |
| Colour         | Rarity and tier always pair colour with a name or a number                                                                          |
| Scribble layer | Decorative. It never takes focus and never blocks a control                                                                         |

## 9. Assets

Item names, looks, prices, animation beats and file formats are in section 11 below. This baseline only sets the look: crayon outline, wax fill, 16 palette colours plus gold for sponsors, light and dark variants.

## 10. How agents use this doc

1. Match the shipped screens in Storybook before you invent a layout.
2. Take colours from the token names in section 2. Never write a raw hex in product code.
3. Use the brush font only at 22 px or larger. Body text is 16 px.
4. Keep the canvas at 320 by 240 logical pixels, scaled with nearest-neighbour, and show only the top-1 guess.
5. Build the phone layout in the same change as the desktop layout. Check 1440 by 900, 1920 by 1080 and 375 by 812 in both themes.
6. Every animation needs a reduced-motion version. Link to section 12 below instead of restating timings.
7. Only Claude Opus 5.5 at medium effort writes UI changes (decision S55). Any other model stops and hands UI work back.

## 11. Cosmetics

Visual direction: Crayon World. Every cosmetic looks like a kid drew it in crayon on lined paper: wobbly outlines, chunky pixels, wax-colour fills. Cosmetics change looks and sound only. None changes score, rarity or depth.

All names, brands and looks are original. No cosmetic uses real brands or third-party characters.

### 1. Naming voice

| Rule                                                     | Good                        | Bad                        |
| -------------------------------------------------------- | --------------------------- | -------------------------- |
| Kid-logic: name what a six-year-old would call it        | Big Spoon, Sandcastle Scoop | Rusty Spade, Bone Shovel   |
| Short: one to three words, say it out loud in one breath | Brrrt Hammer, Twirly Drill  | Pneumatic Excavation Unit  |
| Playful sound or silly word, never a spooky adjective    | Sockette, Squish, Crumbs    | Cursed Wraith, Grim Reaper |
| Cute first, creepy never. Dark mode adds glow, not gore  | Jack O'Lil                  | Haunted Pumpkin of Doom    |

Descriptions follow the same voice: plain, one line, drawable.

### 2. Starter set (free, owned by everyone)

| Kind      | Name         | Look                                                          | Notes                                                       |
| --------- | ------------ | ------------------------------------------------------------- | ----------------------------------------------------------- |
| Tool      | Wobble Spade | Orange crayon spade with a lopsided blade and a brown handle  | Hits with a soft "thup". Blade chips into three crumbs      |
| Character | Blobby       | White bedsheet ghost, two dot eyes, one wobbly smile, no arms | Floats with a slow bob. Neutral purple outline in dark mode |
| Pen       | Plain Crayon | Wax-blue trail, slightly uneven edge                          | No effects. Trail matches the chosen ink colour             |
| Frame     | Doodle Box   | Hand-drawn square border, one corner doubled over             | Same in light and dark mode                                 |

### 3. Points shop

Prices, rarity, stock, end dates and the daily power-up perk of every item live in [catalogue.md](.kiro/specs/sponsor/catalogue.md), which staff then edit in the admin console. This section holds only the look and the animation brief. Rarer items get more animation: a common item has one trick, a rare one an extra beat, an epic one a full set and its own sound, and a limited one a second colour pass in dark mode.

#### Dig tools

Block hit order: swing, hit, crack, break. The "End" column describes the break sprite after the last block of a dig.

| Name             | Look                                                                      | Hit quirk and sound word                                         | End (break)                                                     |
| ---------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- |
| Big Spoon        | Silver dinner spoon, crayon scribble shine, taped to a stick              | Scoops soil like ice cream. "Plink"                              | Bends into a U, then a question mark, then springs back         |
| Duck Scoop       | Yellow rubber-duck scoop with an orange beak for a tip                    | Squeaks on each hit. "Squeep"                                    | The duck pops off and bobs away on a puddle                     |
| Sandcastle Scoop | Red beach spade with a yellow handle and a tiny flag                      | Flips soil over its shoulder. "Fwump"                            | Flag snaps off and flutters down, blade splits into two halves  |
| Pointy Pete      | Pickaxe with a face: two dot eyes and a flat grin on the head             | Wedges in and wiggles free. "Tonk"                               | Pete's head pops off the handle and rolls, eyes spinning        |
| Twirly Drill     | Pink spiral drill like a candy swirl                                      | Spins a hole and sprays crumbs sideways. "Zzzirrp"               | Spiral unwinds into a straight line and flops flat              |
| Map Trowel       | Trowel with a treasure map taped on and a red X on the blade              | The X glows where it hits. "Shff"                                | The map unrolls, the X stamps the ground, the trowel folds up   |
| Brrrt Hammer     | Yellow jackhammer that shakes the whole sprite on every hit               | Rattles the screen one pixel per hit. "Brrrt-brrrt"              | Handle shakes loose, parts hop apart like popcorn               |
| Chonk Digger     | Fat toy digger truck, one wheel bigger than the other, crayon smoke puffs | Scoop arm bonks, bucket tips out a pile of soil. "Chunk-a-chunk" | Wheels roll off in opposite directions, truck sits on its belly |
| Moon Rock Pick   | Grey pickaxe with a cratered moon-rock head and one tiny flag             | Hits float up slowly as if there were no gravity. "Bwoom"        | The head drifts off like a balloon and pops into dust           |

#### Characters

Dig cheer is the reaction when a dig reaches a new depth record.

| Name         | Look                                                             | Personality quirk                                                  |
| ------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| Lil Cloud    | Small grey cloud with two blush spots, a tiny drizzle under it   | Rains a few drops when sad, sun peeks out on cheer                 |
| Sock Puppet  | Striped sock with two button eyes and a felt tongue              | Talks with a flappy mouth on cheer. Slumps inside out when sad     |
| Toast Ghost  | Slice of toast with a ghost face and a butter-pat hat            | Pops up and down when happy. Gets a burnt corner when sad          |
| Teacup Boo   | Teapot-shaped ghost, spout for a nose, steam curl on top         | Steam whistles on cheer. Lid rattles when sad                      |
| Sir Wiggles  | Worm in a tiny top hat with a monocle drawn as a circle          | Tips the hat on cheer. Hat sinks down over his eyes when sad       |
| Mewsper      | Cat wearing a bedsheet with two ear points poking through        | Tail pokes out and flicks. Cheer: sheet flaps off and cat is smug  |
| Peekaboo Owl | Owl in a bedsheet, one eye hole bigger than the other            | Peeks through the big hole on cheer. Hides fully under it when sad |
| Big Bun      | Giant fluffy bunny ghost, stubby ears, always slightly too large | Hops on cheer and the ground shakes a pixel. Ears droop when sad   |
| Lantern Lou  | Little ghost holding a paper lantern with a soft glow            | The lantern brightens on cheer and flickers low when sad           |

#### Pens

| Name             | Look of the trail                                                             |
| ---------------- | ----------------------------------------------------------------------------- |
| Crumbs           | Cookie crumbs drop off the stroke and fade after one second                   |
| Rainbow Smear    | The stroke shifts through the palette like wet paint, then dries to one tone  |
| Wobble Worm      | Stroke is a fat caterpillar that inches along, segments pulse                 |
| Hourglass Pencil | A trail of falling sand dots that settle under the line                       |
| Confetti Pop     | Each stroke end pops a small burst of paper dots in the palette colours       |
| Comet Crayon     | Stroke with a short tail of stars that fades from the tip back                |
| Glow Snail       | Slimy stroke with a slow shimmer that follows the line, tiny snail at the tip |

#### Profile frames

| Name            | Look                                                                        |
| --------------- | --------------------------------------------------------------------------- |
| Washi Tape      | Four corners of striped tape holding the picture, one corner lifting        |
| Crust Frame     | Pizza-crust border with a few pepperoni dots that steam now and then        |
| Sticker Sheet   | Border of tiny stickers: star, heart, moon, smiley, each a different crayon |
| Keyhole Frame   | An old door; the picture shows through a keyhole that blinks wider          |
| Paw Prints      | Muddy paw prints walk around the frame and fade in a loop                   |
| Party Streamers | Paper streamers sag across the top, a party hat tilts on one corner         |
| Gold Star Chart | Teacher chart with a row of gold stars that fill in as the streak grows     |

### 4. Sponsor exclusives

One-off payments. A linked account is required. Refunds revoke the item (S32). Sponsor items use gold crayon and an animated sparkle, which no shop item has.

| Tier   | Name              | Kind      | Look                                                                  | Animation                                                                                                                   | Sponsor page copy                                               |
| ------ | ----------------- | --------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| USD 2  | Gold Sticker Pack | Frame     | Frame of shiny gold star stickers, each with a white glint            | Glints sweep around the border every few seconds                                                                            | You get a gold star frame that twinkles on your profile.        |
| USD 4  | Goldie            | Character | Blobby in a gold-foil sheet and a small paper crown, cheeks sparkling | Idle shimmer. Cheer: crown spins and confetti coins fall                                                                    | You get Goldie, a golden ghost with a crown and a coin shower.  |
| USD 10 | The Golden Spoon  | Tool      | Huge gold spoon with a ribbon bow, rainbow wax shine along the bowl   | "Ding-a-ling" on each hit. Blocks turn into gold dust. At the end the spoon bends into a heart and blows a kiss of sparkles | You get The Golden Spoon, the shiniest digger in the graveyard. |

#### Sponsor page pitch lines

| Use            | Line                                                                    |
| -------------- | ----------------------------------------------------------------------- |
| Page headline  | Help us keep the graveyard open. Get something shiny.                   |
| Subhead        | Sponsors fund the shovels. Everything here is just for looks.           |
| Tier nudge     | Pick a size. Every size sparkles.                                       |
| After purchase | Thanks. Your gold is already digging.                                   |
| Refund note    | Changed your mind? Refunds are easy, and the gold goes back in the box. |

### 5. Request rewards

Earned by drawing the winning entry for a Request from a fictional requester. They carry a small requester mark drawn as a crayon sticker.

| Requester            | Name           | Kind | Look                                                                    | Animation quirk                                                                                           |
| -------------------- | -------------- | ---- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Grave Grounds Coffee | Espresso Auger | Tool | Brown drill bit shaped like a coffee bean, a paper cup lid for a handle | Foams soil with each hit. "Shhhhk-glug". At the end the bit cracks open and releases a little steam heart |
| Bonebreak Bikes      | Spoke Pick     | Tool | Pickaxe whose head is a bike wheel with scribbled spokes and a bell     | Wheel spins on every hit. "Ting-ting". At the end the wheel pops off and wobbles away                     |
| Mothball Laundromat  | Suds Scoop     | Tool | Pale blue scoop with a soap bubble cluster and one stray sock           | Bubbles rise from each hit. "Blub-pop". At the end it bursts into bubbles and drops a clean sock          |

### 6. Halloween set (dark mode)

Three limited items with a Halloween look. Their stock and end date are in the catalogue. Items glow in pumpkin orange and Kiro purple (`#9046FF`) and stay owned after they leave the shop.

| Name            | Kind      | Look                                                                       | Animation                                                                    |
| --------------- | --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Candy Corn Pick | Tool      | Pickaxe with a striped yellow, orange and white candy corn head            | Hits crunch like candy. "Crrrunch". At the end it shatters into sugar pieces |
| Jack O'Lil      | Character | Small pumpkin with a ghost sheet draped over, triangle eyes, a candle glow | Candle flame flickers. Cheer: the pumpkin grin widens and flame turns purple |
| Moonbeam Chalk  | Pen       | Pale purple chalk trail with tiny stars that float up and fade             | Stars drift toward the moon in the top corner of the canvas                  |

### 7. Event items

| Name              | Kind  | How it is given                                | Look                                                            |
| ----------------- | ----- | ---------------------------------------------- | --------------------------------------------------------------- |
| Playtester Ribbon | Frame | Staff grant it to playtesters from the console | Rosette ribbon in the corner with a crayon "I dug first" scrawl |

### 8. Asset notes

Format: PNG sprite sheets, transparent background, nearest-neighbour scaling, no anti-aliasing. Outlines wobble by hand. Each asset ships a light and a dark palette variant unless noted.

| Kind      | Size                                              | States                                     | Frames per state                         |
| --------- | ------------------------------------------------- | ------------------------------------------ | ---------------------------------------- |
| Tool      | 32x32 in play, 64x64 in shop preview              | idle, swing, hit, crack, break             | idle 2, swing 3, hit 2, crack 2, break 4 |
| Character | 32x32 in play, 64x64 in profile and cheer overlay | idle, happy, sad, dig cheer                | idle 2, happy 2, sad 2, dig cheer 4      |
| Pen       | 32x32 trail tile, 64x64 shop preview              | trail (one repeating tile or particle set) | trail 4, plus 1 stroke-end burst if used |
| Frame     | 64x64 corner and edge tiles, 9-slice              | static, plus animated overlay where listed | static 1, animated overlay 4             |

Tool break sprites need extra pieces: ship the broken parts as separate 16x16 sprites so the engine can scatter them.

Sound: each tool has one hit word and one break word, under 400 ms, with a mute that follows the global mute (A11). Respect reduced motion: swap animated states for the static hit frame and skip screen shake.

Colour: keep each cosmetic to the 16-colour palette (A10) plus gold, which is reserved for sponsor items.

## 12. Motion and strata

Direction: Crayon World. Kid crayon on lined notebook paper, wobbly, pixel-crayon. All times are milliseconds. Easing names are CSS names. Every animation has a reduced-motion version (section 3 and each section after it).

Global rules:

- Wobble means the redraw jitters at 8 fps (stepped, 125 ms per frame) with 1 to 2 px offsets. It never tweens smoothly.
- Crayon crumbs are 4 to 6 px squares in the layer's colours, 10 to 16 per shatter, with gravity and a 400 to 600 ms life.
- Looping decorations pause when the tab is hidden and when reduced motion is on.
- Constants live in one `motion` config (names in `UPPER_SNAKE_CASE`, for example `DIG_BLOCK_MS`), so the animator and engineer tune the same numbers.

### 1. Strata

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

### 2. Rarity tiers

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

### 3. Dig sequence per round

Trigger: the player taps the submit button ("Bury it: {guess}") at any point while drawing. The drawing shrinks to a thumbnail on the right of the shaft. The shaft column widens (250 ms) so the fall has room.

The dig is a small physics toy drawn on a canvas over the shaft, updated with `requestAnimationFrame` on a fixed step of 1/240 s. The equipped tool from section 11 below drops into a column of crayon blocks, tumbles, bounces and breaks them one by one. Everything is drawn in the Crayon World style: wax fill, hatching in the layer's hatch colour, a 2.6 px dark outline that wobbles at 8 fps. Blocks use the colours of the layer they sit in (section 1). There are no pixel-block textures.

Constants live in the `motion` config: `DIG_STEP`, `DIG_MAX_MS` (4,700), `DIG_GRAVITY` (2,300 units/s², times 1 + 0.14 per tier), `DIG_BOUNCE` (15 units), `DIG_ZOOM` (170 of 300 units wide), `DIG_RM_SLIDE_MS` (320).

#### Strikes and the rarity payoff

The shipped dig is strike by strike. Each strike lands one depth step, and the hole, the counter and the camera move only then. The first strike waits 380, and each gap after it is shorter. For tiers 4 to 6, the last 20% of strikes play at the fastest gap. The tool is 40% of the shaft's width, and every strike shakes the soil 2 px, growing to the tier's peak on the last strike. The payoff grows with each tier, and `TIER_PAYOFF` in the `motion` config holds the numbers.

| Tier      | Strikes | Fastest gap | Build-up before the last strike           | Last-strike shake | Landing                                                                             |
| --------- | ------- | ----------- | ----------------------------------------- | ----------------- | ----------------------------------------------------------------------------------- |
| Crumb     | 2       | 300         | none                                      | 2 px              | Gem and badge, sparkle                                                              |
| Pebble    | 3       | 285         | none                                      | 2.5 px            | Gem and badge, sparkle                                                              |
| Nugget    | 4       | 270         | none                                      | 3 px              | "Nice find!" stamp with the depth and layer                                         |
| Crystal   | 5       | 250         | 320: tool raised, soil trembles, rumble   | 4 px              | Boom under the crunch, "Rare find!" stamp                                           |
| Relic     | 6       | 250         | 480, the same                             | 5 px              | Boom, "Very rare!" stamp, 60 confetti bits                                          |
| Moonstone | 8       | 250         | 720: slow wind-up, moonlight pulses below | 6 px              | Slow-motion swing, a giant gem flash, "KA-BOOM, sparkle-sparkle", 140 confetti bits |

Each build-up shows a line ("Something glints below...", "Something big is down there...", "The ground is humming..."). A Crumb dig takes about 1.0 s and a Moonstone dig about 4.6 s, reveal included. Reduced motion plays the same strikes with no shake, crumbs, flash or confetti: the depth steps, the camera glides 200, and the sounds and lines still escalate.

#### Blocks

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

#### Physics beats

| Beat          | What happens                                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drop          | The tool starts above the hole, already falling and slowly spinning, and accelerates under gravity                                                                                                  |
| Hit           | It lands on the top block: the block loses 1 health, shakes for 100 ms, shows the next crack stage and throws 8 crumbs. The view kicks 2.5 to 7 px                                                  |
| Bounce        | The tool rebounds about 15 units with a random spin and a small sideways push. The hole walls bounce it back                                                                                        |
| Crack stages  | Each block shows up to 3 crack lines, one more each time it loses a third of its health                                                                                                             |
| Shatter       | At 0 health the block breaks into 6 shards and 12 crumbs, special blocks add 14 sparkles. The view kicks up to 9 px. The tool keeps half its speed and falls on                                     |
| Camera        | The view zooms in to 170 units wide and follows the tool, easing 18% a frame toward 40% from the top                                                                                                |
| Metre counter | Rolls with the lowest point the tool has reached, from the old total to the new one. A layer swipe plays when the counter crosses a layer                                                           |
| Land          | After the last block the tool hits the new floor, bounces at 32% until it rests, turns upright and centres. The view zooms back out (about 300 ms)                                                  |
| Ending beat   | The tier badge stamps in (section 2) and the drawing pins to the wall                                                                                                                               |
| Core break    | Only when the total reaches 400 m: the tool splits into handle and head, which fly apart with gravity and fade over 900 ms, with a core-coloured burst. Each tool's own break look is in section 11 |

Crumbs are 3.5 to 6 unit squares in the block's fill and hatch colours with a dark outline, 0.45 to 0.6 s life. Shards are 7 to 14 unit crayon polygons, 0.6 s life. Sparkles are 8-point crayon stars, 0.8 s life.

Budget: the simulation is measured once before it plays. If the fall would take longer than `DIG_MAX_MS`, playback speeds up to fit. A Crumb dig takes about 1.2 s, a Moonstone dig about 2.5 s, plus about 0.5 s for the last crumbs and the zoom-out. The same seed gives the same fall every time.

Skip: a tap anywhere on the dig panel, or "Skip dig", jumps to the end state: the hole is dug, the tool rests on the new floor, the counter shows the total and the badge appears.

Reduced motion:

- No shake, no zoom, no crumbs, shards or sparkles, no tumbling.
- The tool slides straight to the new floor in 320 ms while the hole grows with it.
- The counter steps to the new total and the badge fades in (150).

Fail (timeout, or a submitted guess that is not in the theme): the same canvas drops the tool from 100 units onto the unchanged floor, where it bounces in a grey dust puff. The fail beats in section 4 play on top.

Sound: see section 8.

### 4. Fail feedback

Triggers: the 30 s timer ends before the player submits, or the player submits a guess that is not in the theme's class list. Score for the round is 0 m.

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

### 5. Daily summary after round 7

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

### 6. Room fuse (Ghost Rooms)

The fuse is shown by inflation only. A seconds number appears only with reduced motion.

#### Centrepiece options

| Option             | Look                                                                     | For                                                                                    | Against                                                                                                |
| ------------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A. Pumpkin balloon | A crayon pumpkin with a string and a green stem, puffs from 100% to 160% | Matches the Halloween theme in both modes, pop reads clearly, easy to read at distance | Less unique                                                                                            |
| B. Puffy ghost     | A white crayon ghost that fattens                                        | Fits "Ghost Rooms"                                                                     | Players are drawn as ghosts, so it can look like a player. White ghost has low contrast on light paper |

Recommendation: A, the pumpkin balloon. It does not confuse players with avatars and reads in both modes.

#### Inflation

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

#### "Your turn!"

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

#### Hearts

| Event              | Start | Length | What happens                                                                                                                                         |
| ------------------ | ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heart lost         | 0     | 700    | The heart cracks in two (200), halves drop with a bounce (300), they fade to a grey outline (200). The avatar flashes red twice (2 × 100).           |
| Heart gained       | 0     | 800    | A new heart draws itself with a crayon stroke (300), pops to 120% (150), settles to 100% (150), with 4 pink sparkles (200). The avatar bounces once. |
| Last heart warning | loop  | 1,000  | The last heart beats slowly (scale 1 to 1.12)                                                                                                        |
| Eliminated         | 0     | 900    | The avatar fades to a ghost (opacity 50%), floats up 12 px and bobs. A "BOO" bubble pops, and the avatar moves to the sidelines row                  |

Reduced motion: heart lost or gained swaps the icon with a 150 fade, no sparkles, no cracks.

#### Winner

| Beat      | Start | Length | What happens                                                         |
| --------- | ----- | ------ | -------------------------------------------------------------------- |
| Hush      | 0     | 300    | Everything else dims 50%                                             |
| Spotlight | 300   | 400    | A crayon spotlight circle draws on the winner, in the theme's accent |
| Crown     | 700   | 300    | A paper crown drops on the winner's head and bounces                 |
| Confetti  | 700   | 2,000  | Crayon confetti rains (40 pieces, 5 colours)                         |
| Label     | 1,000 | 300    | "Last ghost standing!" stamps in                                     |
| Buttons   | 1,600 | 200    | Rematch, Leave appear                                                |

Reduced motion: the dim, the crown and the label appear at once, no confetti, a static spotlight.

### 7. Theme notes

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

### 8. Sound words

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
