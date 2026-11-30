# Prototype vs built: differences

Source: `docs/design/prototypes/dir-2.html` against the built app, captured by `node scripts/visual-capture.mjs` into `shots/proto` and `shots/before` (375x812 and 1440x900, light and dark; shots are not committed). Names below match file names, e.g. `home-1440-light.png`.

## Cross-cutting (fix once, applies to every screen)

1. **App shell.** Prototype: no solid header bar. A lined-notebook page (`repeating` blue rule lines, red margin line at x=72px) fills the viewport. The top row sits on the paper: wordmark with a purple hand-drawn underline (Daily's tab has a yellow underline, Draw pink, Multiplayer purple), tabs with an icon each (shovel, pencil, people, bag, person), a points sticker pill (`8,340 pts`), a 3-way segmented theme control (Light / Auto / Dark, active segment purple), and a sound button. Built: a full-width cream bar with plain text tabs, no icons, no points pill, one gear icon, wordmark with no underline, content capped at a 976px column with large empty gutters.
2. **Mobile nav.** Prototype at 375: bottom tab bar with five icon+label tabs (Daily, Draw, Multi, Shop, Profile), the theme control in the top row. Built: a text tab row under the header that overflows horizontally ("Profile" is cut off), no bottom bar.
3. **Mode header.** Prototype: tilted sticker tape title (`Daily Dig` yellow, `Doodle Requests` pink, `Ghost Rooms` purple), then a bold lead word ("Solo", "Live room") plus a one-line status, and a wavy-underlined link on the right ("All modes", "Leave room"). Built has the tape title but the subtitle and right link text differ ("Home", "All rooms", "All Requests") and the tape is smaller.
4. **Full-bleed layouts.** Prototype screens use the whole 1440 width in 3-column app layouts (sidebar, stage, sidebar). Built stays in one narrow centred column and leaves the right 30% empty on Daily, Shop and Rooms.
5. **Sticker cards.** Prototype cards: 3px ink border, hard 5px offset shadow in ink on bottom and right, 14px radius, a slight per-card tilt (about -1deg to 1deg) on home and requests. Built cards have the border and shadow but no tilt, and the shadow is thinner. Nested cards (palette, tool bar) in the prototype are also stickers; built controls float with no container.
6. **Controls.** Prototype colour palette is a single horizontal row of 16 square swatches inside a sticker toolbar under the canvas, selected swatch has a purple ring. Tools are icon+label chips (Thin, Thick, Eraser, Undo, Clear). Built: a 3-column grid of 15 round swatches to the right of the canvas, plain text buttons "Pen/Eraser/Thin/Thick/Undo/Clear" with no icons, and the pen mode chip is not in the prototype.
7. **Canvas framing.** Prototype: the 320x240 pad is inside a white sticker frame with a hard shadow and centred in the stage with the Ghost bubble and the big yellow `Bury it: pizza` button directly under it. Built: a beige canvas with a thin ink border and no shadow, offset left of centre, with the guess row pushed to the bottom edge of the viewport (partly cut off at 900px high).
8. **Background and paper.** Prototype paper is cream with ruled lines; dark mode is a deep purple night with the same lines. Built is a flat cream with no lines. Footer: the prototype has none on app screens; built shows the footer (Privacy, Terms, Refunds, Feedback) under every screen.
9. **Tilt, tape and wobble.** Prototype tape pieces (small yellow or purple strips above cards) and the SVG wobble filter on illustrations. Built has neither on non-home screens.
10. **Dev badge.** The Next dev "N" button appears bottom left in every built shot (dev only, ignore).

## Home (`home-*`)

- Prototype is one hill scene that fills the screen: title "Pick a spot on the crayon hill" with a yellow marker highlight on "crayon hill", a subtitle, a kite, a smiling sun top right, a "scribble here!" note, a winding river, a row of nine coloured houses with room signs (`Cozy Crypt 4 of 8 Join`) and `3/8` badges, a signpost with Create room / Join by code, a Quick join button, a ghost with a shovel next to a dirt hole, and a cork billboard with a pinned request and a reference picture.
- The three mode cards are placed on the hill at different positions and tilts, each a sticker with tape: Daily Dig (left, with meta row "Just you / About 3 min / Once a day" and a progress sign "Round 3 of 7, 19 m, Wormy Soil, New dig in 09:44:10"), Ghost Rooms (centre, "9 rooms live, 37 players, 2 to 8 players"), Doodle Requests (right, with "30 s" meta). The primary actions are on the hill: yellow `Continue round 3`, wood signs, purple `Quick join`, pink `Draw it`, `Vote on drawings`, plus a prize sticker ("The best drawing wins the Espresso Auger").
- Built: pale blue sky, a smaller hill band, one house, one dirt mound, one billboard, two small ghosts, then three equal cards in a row with a button each. No houses list, no rooms, no live data, no kite or river, no progress sign, no cork board content, no prize card. The title is just "OddSketch" with a generic tagline.
- 375: prototype stacks the cards over the hill with the bottom tab bar and a theme segment top right; built shows a text nav row and a short sky and hill band before the cards.
- Dark: verify `home-*-dark`; prototype goes to a purple night with lit windows (`.win` glow), built dark must get the same sky and window glow.

## Daily draw (`daily-draw-*`, prototype `daily-draw-1440-light`)

- Prototype is a 3-column layout. Left: "The Shaft" sticker (title and `19 m`) with the strata strip: a sunny sky and grass, brown soil, striped clay and blue rock layers with item art, depth marks `50 m` `100 m`, a layer label sticker `Wormy Soil`, a shovel in the shaft and previous drawings pinned on the wall. Centre: a header sticker "Round 3 of 7" with six progress dots (filled brown, yellow, current ringed purple), prompt "Draw something you can eat" with yellow highlighter on words, a timer `0:07` with a stopwatch icon; the canvas frame; the Ghost bubble and Bury button; the toolbar sticker. Right: "Today's dig" list of seven prompts with a numbered dot and result metres, and a dashed Billboard box with a supporter-gifts button.
- Built: only a single wide progress bar (yellow) and "Round 1 of 7 Check-up" text, the canvas and a side palette. No shaft, no round dots, no day list, no billboard, no timer readout, and the prompt is a theme name ("Check-up") instead of a sentence.
- Low confidence state: prototype shows a dashed `Ghost thinks: ...` bubble and a disabled `Keep drawing` button. Built has a dashed `off prompt` chip inside the button, but no dashed Ghost thinks bubble state. Check against `daily-draw-guess` and add the low-confidence state.

## Daily result (`daily-dig-*` vs `daily-result-*`)

- Prototype: the same 3-column frame. The canvas is replaced by the drawing as a tilted polaroid with the label under it ("pizza"), a big pixel `47 m` number, a `Crystal` tier sticker with a coloured dot, and a yellow `See what others drew` button. The shaft updates (the dig animates to 47 m, the new drawing is pinned on the wall at that depth), the round dots fill with tier colours, and the day list shows `+28 m`.
- Built: the result screen is a standalone "What others drew" card with percentage bars and a Next round button. There is no depth number, no tier sticker, no shaft, and no tilted drawing card. The "what others drew" step should follow the result, as it does in the prototype.

## Daily end of day (`daily-summary-*`)

- Prototype has a summary with total depth, the seven drawings and a share control. Built needs the same screen (not captured: needs a full run; check the prototype shot and compare to `src/features/daily-dig` summary).

## Doodle Requests (`draw-requests`, `draw-draw`, `draw-vote`, `draw-board` vs `board`, `board-campaign`, `board-draw`, `board-vote`)

- Prototype Draw tab is one workspace. Left column: "Requests" list of tilted sticker cards, each with the requester line and an icon, a framed reference picture, the prompt in bold, the win reward with a cosmetic icon (`Win: Espresso Auger`), time left and a `Draw it` button; the selected request is highlighted with a purple outline. Centre: the prompt header with a timer, the canvas, the toolbar sticker, a `Send my drawing` bar with the safety note. Right: a "Pick the better drawing" voting panel (Drawing A or Drawing B thumbnails) and a Billboard with pinned winners ("by @pixel_marrow, 41 wins").
- Built: the campaign page is one card with a status chip, a title, requester link, reward text and a Draw it button, and then empty space. No reference picture is shown, no list of other requests, no drawing workspace on the same page, no billboard, no inline vote. The draw and vote pages are separate routes (see their shots) with a plain toolbar.
- The tape title colour is pink in both but the built one reads "Request" and the prototype reads "Doodle Requests".

## Ghost Rooms (`multi-holder`, `multi-spectator`, `multi-winner` vs `rooms*`)

- Prototype holder view, 3 columns. Left: room card ("Wheels of Doom"; chips `Code GRVE`, `Public`, `2 hearts`, `15 s fuse`) and a player list: avatar badge (ghost, toast, cat, cloud, bunny), name, three heart icons, a `you` chip on the holder (yellow row with purple outline), and a dashed row for an eliminated player. Centre: a huge tilted yellow `Your turn!` sticker, instruction text with highlighted words ("Draw something with wheels"), a large pumpkin (the fuse) with a number box `12` beside it, the canvas in a purple-outlined frame, `Ghost says: bicycle` and a purple `Pass it: bicycle` button, and the toolbar sticker. Right: "Room chat" sticker with coloured speaker names, a message input and a yellow `Send` button.
- Built: the match is a small pumpkin with a ring of player badges in a tiny cluster at the top left, a small canvas, the palette column at the right, a dashed `Draw something` button, then Tombstones and chat boxes at the bottom. The mode header is cut off at the top of the viewport (scrolled), the status is a small `Your turn!` chip, and nothing uses the full width.
- The fuse, the player list with avatars and hearts, chat and tombstones should become the three columns above. At 375 the prototype shows chat in a sheet opened by a demo "Room chat (phone)" chip.
- Lobby and room list (`rooms`, `rooms-lobby`, `rooms-created`): the prototype lists rooms as house signs on the hill and in a list; compare each built shot against `home-*` and `multi-*` and align headings, chips and sticker cards (needs a second look after the shell is fixed).

## Shop (`shop-tools-*`, `shop-sponsor-*` vs `shop-*`)

- Prototype: a "Try it on" preview sticker at the left (a mini scene: ghost with the tool on a grass hill, the pen swatch and the frame), a "Shop" title with "You have 8,340 pts", a tab chip row (Tools, Characters, Pens, Frames) with the active tab purple, and a five-column grid of cards with a framed art tile on beige, the item name, rarity chips (`Starter`, `Common`, `Rare` in blue, `Epic` in violet, `Legendary` in yellow) plus event chips (`Halloween`, `Request`), a description with the sound text, the price, and a "Win a Grave Grounds Coffee request" note for sponsor items. The selected card has a purple outline; the Equipped state is a dashed chip.
- Built: a yellow `Shop` tape, a yellow `520 pts` pill, a "Tools" label sticker, then four cards per row with a dashed art box showing the same generic diagonal spade in a different colour for every tool (no real tool art), no description, no sound text, rarity chip colours differ (Rare is purple, not blue), `Buy` buttons are present but there is no Try it on preview, no tab chips for the other categories visible above the fold, no event chips.

## Profile (`profile-linked-*` vs `profile-*`)

- Prototype: a left sticker with a large framed avatar (the ghost with the equipped tool on a hill, inside the equipped frame), the name `Moody Teapot 4821`, "Linked to Google · progress is saved", a 2 by 2 list of equipped items (icon, kind, name) and a `Change in shop` button. Right: five stat cards across the top in the pixel number font (`Daily streak`, `Total depth`, `Best dig`, `Points`, `Multiplayer wins`), a tall "Last 7 digs" bar chart where each bar is coloured by the rarest tier found that day (yellow, brown, grey, teal, violet) with metre labels, and a dashed note "Wins are saved. Rooms count a win when you are the last one with hearts."
- Built: a wide header card with a tiny empty frame icon instead of the avatar scene, a Linked chip, Points and Streak lines, four small stat cards, a text "Daily history" list, and a "Your stuff" grid of item cards. No bar chart, no avatar preview, no equipped summary.

## States the built app is missing

- Dashed `Ghost thinks: ...` low-confidence bubble above a disabled `Keep drawing` button (Daily and Rooms).
- Off-theme guess feedback (`daily-offtheme-*`, `multi` pop state) and the fuse sweat and wobble stages (calm, wobbling, sweating, pop).
- Shaft growth animation, tier sticker on the result and the Crystal / Relic colours.
- Winner screen (`multi-winner-*`).
- Guest and linked profile variants.

## Suggested order for FEAT-002 to FEAT-004

1. App shell: notebook paper background, icon tabs, bottom tab bar on phones, points pill, 3-way theme segment, sound toggle, no footer on app screens, wider layout containers.
2. Shared pieces: toolbar sticker with a horizontal palette and icon tool chips, canvas frame with Ghost bubble and `Bury it` row, sticker tilt and tape.
3. Home hill, then Daily (shaft, round dots, day list, billboard, result card), then Rooms, then Requests, Shop and Profile.
