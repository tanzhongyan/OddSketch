# Design

Baseline for every OddSketch screen. The look is Crayon World: a kid draws the whole game in crayon on lined notebook paper. The working prototype is `docs/design/prototypes/dir-2.html`. Open it at `#daily`, `#draw`, `#multiplayer`, `#shop` or `#profile`. Sub-states open with a second segment, for example `#daily/fail` or `#multiplayer/warning`. Screenshots are in `docs/design/prototypes/shots/dir-2-*.png`.

Sources: `docs/product/decisions.md` S47, `docs/design/cosmetics.md` for items, `docs/design/motion-and-strata.md` for animation.

## 1. Direction

| Item      | Choice                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| Direction | Crayon World. The owner picked it on 2026-11-30 (`docs/design/prototypes/direction-approved.md`)                 |
| Liked     | Layouts that recompose per viewport, a page you can scribble on, rudimentary cute crayon drawing                 |
| Themes    | Light, Dark, Auto. Auto follows `prefers-color-scheme` and is the default. A three-way toggle sits in the header |
| Light     | Daylight paper: cream notebook page, blue rules, red margin line                                                 |
| Dark      | Crayon Halloween night: navy-purple paper built around pumpkin orange and Kiro purple `#9046FF`                  |
| Tabs      | Daily, Draw (ad bounties), Multiplayer, Shop, Profile. There is no Results tab; results show inline in Daily     |

## 2. Palette and tokens

Hex values below come from the prototype. `packages/shared/tokens.ts` stores `oklch()` values, so convert when the tokens are added. Existing token names are reused where the meaning matches. Names marked new need a token entry. Do not edit `tokens.ts` from this document.

### Surfaces and text

| Role                      | Token                 | Light     | Dark      |
| ------------------------- | --------------------- | --------- | --------- |
| Page paper                | `background`          | `#FCF6E4` | `#15102B` |
| Paper rules               | `paper-line` (new)    | `#C9DCEF` | `#2A2152` |
| Margin line               | `paper-margin` (new)  | `#EFB3B3` | `#5A2F6E` |
| Body text                 | `foreground`          | `#241D38` | `#F6F0FF` |
| Sticker card              | `card`                | `#FFFDF6` | `#221A45` |
| Card text                 | `card-foreground`     | `#241D38` | `#F6F0FF` |
| Second panel, hover wash  | `secondary`, `accent` | `#F4ECD4` | `#2D2357` |
| Secondary text            | `muted-foreground`    | `#4D4566` | `#CBC1E8` |
| Outline and hard shadow   | `border`              | `#241D38` | `#A58CF0` |
| Hard shadow only          | `shadow` (new)        | `#241D38` | `#07040F` |
| Art chip behind cosmetics | `chip` (new)          | `#F4ECD4` | `#FBF3DC` |

### Action and brand

| Role                                              | Token                    | Light     | Dark      |
| ------------------------------------------------- | ------------------------ | --------- | --------- |
| Primary button                                    | `primary`                | `#F6C62F` | `#FF9A2E` |
| Primary button text                               | `primary-foreground`     | `#241D38` | `#1A1230` |
| Kiro purple fill (selected chip, focus ring base) | `brand-purple` (new)     | `#9046FF` | `#9046FF` |
| Purple text and links                             | `brand-purple-ink` (new) | `#5E22C2` | `#CDB0FF` |
| Focus ring                                        | `ring`                   | `#5E22C2` | `#CDB0FF` |
| Pumpkin                                           | `pumpkin` (new)          | `#F28C28` | `#FF9A2E` |
| Pumpkin hot (fuse sweating)                       | `pumpkin-hot` (new)      | `#E5452B` | `#FF5A3C` |
| Pumpkin text                                      | `pumpkin-ink` (new)      | `#9A3F04` | `#FFB45E` |
| Fail text                                         | `error`, `destructive`   | `#B3261E` | `#FF948A` |
| Success text                                      | `success`                | `#1B6F36` | `#8FE3A7` |

### World and tiers

| Role                               | Token                                | Light                | Dark                 |
| ---------------------------------- | ------------------------------------ | -------------------- | -------------------- |
| Sky                                | `sky-scene` (new)                    | `#BFE6FA`            | `#241A52`            |
| Dug hole                           | `hole` (new)                         | `#4A3A30`            | `#0B0617`            |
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

### Contrast, computed from the hex values above

| Pair                           | Light | Dark  | Need |
| ------------------------------ | ----- | ----- | ---- |
| Body text on paper             | 14.87 | 16.50 | 4.5  |
| Body text on card              | 15.78 | 14.46 | 4.5  |
| Body text on second panel      | 13.61 | 12.64 | 4.5  |
| Secondary text on paper        | 8.24  | 10.81 | 4.5  |
| Secondary text on card         | 8.75  | 9.47  | 4.5  |
| Secondary text on second panel | 7.54  | 8.28  | 4.5  |
| Primary button text on button  | 9.97  | 8.45  | 4.5  |
| White text on purple chip      | 4.66  | 4.66  | 4.5  |
| Purple text on card            | 8.31  | 8.64  | 4.5  |
| Fail text on card              | 6.42  | 7.57  | 4.5  |
| Success text on card           | 6.12  | 10.54 | 4.5  |
| Outline on card                | 15.78 | 5.85  | 3    |

Text drawn on a stratum colour sits on a plate in `card`, never directly on the layer.

## 3. Type

| Use                          | Font          | Size                                                                  | Notes                                              |
| ---------------------------- | ------------- | --------------------------------------------------------------------- | -------------------------------------------------- |
| Display and headings         | Caveat Brush  | 44 px page title, 30 px section, 24 px card title, 60 px "Your turn!" | Never below 22 px. Fallback `Segoe Print`, cursive |
| Body and labels              | Shantell Sans | 16 px body, 14 px small, 12 px minimum label                          | 12 px only for tags and tab labels                 |
| Numbers, timer, guess bubble | Pixelify Sans | 18 to 84 px                                                           | Metre counter, points, timer, "Ghost says"         |

Loaded from Google Fonts with `display=swap`. Phone body text stays at 16 px.

## 4. Spacing and layout

Spacing steps are 4, 8, 12, 16, 20, 24 px. Cards use a 3 px outline and a hard offset shadow of 4 by 5 px with no blur. Corner radii differ per corner so edges look hand-cut.

| Viewport       | Rule                                                                                                                                                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1180 px and up | Three columns that fit the screen height. Daily: shaft 340, stage, side list 300. Draw: bounties 320, canvas, vote and billboard 320. Multiplayer: roster 250, arena, chat 280                                                                                                      |
| 700 to 1179 px | Two columns. The side column and chat hide. Draw puts vote and billboard under the canvas                                                                                                                                                                                           |
| Under 700 px   | One column. A bottom tab bar (68 px) replaces the header tabs. The header keeps brand, theme toggle and sound. Draw shows one of four panes (Bounties, Draw, Vote, Billboard) chosen by chips. Daily shows a mini depth bar while drawing and the full shaft during dig and summary |
| All            | No horizontal scroll. The page may scroll vertically on phone. Desktop game screens do not scroll                                                                                                                                                                                   |

The drawing canvas is 320 by 240 logical pixels at 4:3, scaled with nearest-neighbour to the largest box that fits. On phone it is the full content width.

The whole page takes scribbles: drag on empty paper to draw in crayon. Strokes fade after about 12 seconds. On touch, scribbling is off where the page scrolls.

## 5. Components

| Component     | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sticker card  | `card` fill, 3 px `border`, wobbly radii, hard shadow. Alternate panels use `secondary`. Dashed outline marks house cards and notes                                                                                                                                                                                                                                                                                                  |
| Button        | 48 px tall, Caveat Brush 24 px, `primary` fill. Hover lifts and tilts 0.6 degrees. Press collapses the shadow. Disabled is dashed on `secondary`                                                                                                                                                                                                                                                                                     |
| Chip          | 44 px tall, pill with uneven corners. Selected is `brand-purple` with white text                                                                                                                                                                                                                                                                                                                                                     |
| Tag           | 24 px tall, 12 px bold. Rarity tags use fixed pastel fills with dark text in both themes                                                                                                                                                                                                                                                                                                                                             |
| Toolbar       | 16 swatches (44 px targets on phone), then Thin, Thick, Eraser, Undo, Clear. Phone shows five equal icon buttons with 12 px labels                                                                                                                                                                                                                                                                                                   |
| Guess bubble  | Bottom left of the canvas, Pixelify Sans 18 px, "Ghost says: **pizza**". Hidden while the canvas is empty. It shows the top-1 label only                                                                                                                                                                                                                                                                                             |
| Confirm bar   | Replaces the toolbar at time-up. "Bury it: pizza" is the primary action, "not this?" reveals the other guesses and "none of these"                                                                                                                                                                                                                                                                                                   |
| Round bar     | "Round 3 of 7", seven pips (tier colour when done, cross on fail, ringed when current), prompt, timer                                                                                                                                                                                                                                                                                                                                |
| Shaft         | Cut-through of nine strata with side decorations, a 52 unit wide hole, pinned drawing cards, 50 m ticks, a layer label plate. Cards pin to the right wall for odd rounds and the left wall for even rounds                                                                                                                                                                                                                           |
| Fuse balloon  | Crayon pumpkin at the centre of the arena. Scale runs 1.0 to 1.6 with fuse time. Faces: calm, wide-eyed, pinched. Sweat drops and red-orange fill in the last third. A dashed ring marks the pick window                                                                                                                                                                                                                             |
| Turn banner   | Holder: "Your turn!" in 60 px brush text, stamped and tilted, with a pulsing purple frame on the canvas. Spectator: "Name is drawing" bubble, an arrow on the holder, other avatars dimmed                                                                                                                                                                                                                                           |
| Cosmetic card | Art on a `chip`, name, rarity tag, one line of copy, price or status                                                                                                                                                                                                                                                                                                                                                                 |
| Sponsor strip | Gold-outlined section with three tier cards that each show the item the tier grants. Copy is warm and plain, with no pressure                                                                                                                                                                                                                                                                                                        |
| House card    | Dashed card in a billboard slot: "The billboard keeps OddSketch free. Supporters get an exclusive cosmetic."                                                                                                                                                                                                                                                                                                                         |
| Mode tape     | Washi-tape label for a mode: icon, Caveat Brush 28 px (22 px on phone), tilted 2 degrees, in the mode accent. Daily Dig uses yellow `#F7D23E` with dark text, Ghost Rooms uses Kiro purple `#9046FF` with white text, Ad Bounties uses pink `#F58FB9` with dark text, in both themes. The matching tab underline and phone tab icon use the same accent                                                                              |
| Mode zone     | Home (`#home`) shows one zone per mode: a doodled scene on top (Daily: shaft through the strata; Ghost Rooms: ghosts passing a pumpkin balloon at night; Ad Bounties: the billboard with the winner and the open house slot), then the mode tape, a one-line explanation, facts for who and how long, live status and one primary button in the mode accent. Desktop shows three columns with Daily widest; under 1180 px they stack |
| Mode header   | First row of the Daily, Draw and Multiplayer screens: the mode tape, a short line (for example "Solo · new dig in 07:42:10") and a link back to home ("All modes" or "Leave room")                                                                                                                                                                                                                                                   |
| Toast         | Bottom centre, 14 px bold, 2 second life                                                                                                                                                                                                                                                                                                                                                                                             |

Art style: SVG with a 1.7 to 2.2 px dark outline, flat wax-colour fills, no gradients. A displacement filter wobbles outlines and re-seeds at 8 fps.

## 6. Motion

Full timings, beats and reduced-motion variants are in `docs/design/motion-and-strata.md`. Do not copy them here.

| Rule            | Value                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Wobble          | Stepped at 8 fps (125 ms), never a smooth tween                                                                                         |
| Dig             | Per block: drop 100 ms, three cracks 50 ms each, shatter, camera follow 220 ms. Tap skips                                               |
| Fail            | 280 ms shake, scribble X, "Nothing dug up" plate                                                                                        |
| Fuse            | Linear inflation over the fuse time; pop on failure; seconds shown only with reduced motion                                             |
| Hover and press | 100 to 120 ms                                                                                                                           |
| Reduced motion  | No shake, crumbs, confetti, wobble or ambient loops. States cross-fade. The fuse shows a seconds number and steps size every 10 percent |

## 7. Sound mood

Short, dry and toy-like: crayon scratches, wooden taps, paper pops. Nothing over 600 ms except the Moonstone reveal. Sound is on by default with a visible mute switch. Reduced motion does not mute. The word list per event is in `docs/design/motion-and-strata.md` section 8. The prototype plays only placeholder blips.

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

Item names, looks, prices, animation beats and file formats are in `docs/design/cosmetics.md`. This baseline only sets the look: crayon outline, wax fill, 16 palette colours plus gold for sponsors, light and dark variants.

## 10. How agents use this doc

1. Open `docs/design/prototypes/dir-2.html` first and match its screen. Do not invent a layout that the prototype already answers.
2. Take colours from the token names in section 2. Never write a raw hex in product code.
3. Use the brush font only at 22 px or larger. Body text is 16 px.
4. Keep the canvas at 320 by 240 logical pixels, scaled with nearest-neighbour, and show only the top-1 guess.
5. Build the phone layout in the same change as the desktop layout. Check 1440 by 900 and 375 by 812 in both themes.
6. Every animation needs a reduced-motion version. Link to `docs/design/motion-and-strata.md` instead of restating timings.
7. Only Claude Opus 5.5 at medium effort writes UI changes (decision S55). Any other model stops and hands UI work back.
