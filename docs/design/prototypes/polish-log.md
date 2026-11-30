# Polish Log

Each direction records the three worst problems found in its first screenshots and the fixes.

## dir-1 Moonlit Descent

1. Home at 1440 px: the rooms row overflowed (scroll width 1590) and the billboard hit the title. Fixed the grid, shrank the title and grounded the billboard.
2. Room: the candle fuse was 28 px wide and the lap toast covered the room chips. The candle is now 112×256 px on desktop and the toast sits at the bottom.
3. Result and phone top bar: the strata hid under the top bar and the player plate wrapped to three lines. Moved the strata down and shortened the plate on phone.

## dir-2 Crayon World

1. Shop: stickers were tiny and crammed. Redrew larger art and set shelf stickers to 144 px.
2. Room: bunting overlapped the player strip and the fuse ghost read as a pink blob. Moved the strip and drew outlines after fills.
3. Home: a duplicate billboard render overlapped the room buttons on phone. Removed it and rebuilt the phone billboard.

## dir-3 Haunted Riso Zine

1. The halftone moon and dark hills sat behind text. Shrank the moon into the header and lowered the hills.
2. Home: the player sticker covered the headline and the shovel sticker clipped the bounty. Moved and padded both.
3. Phone draw scrolled sideways (379 px). Tool grids now shrink, and the time-up state fits above the bottom bar.

## dir-2 Crayon World baseline

Round 1 (first screenshots of the rewritten prototype):

1. Daily at 1440 px: the canvas collapsed to a 190 px box because the stage column did not stretch. The pad box now fills the column and the canvas is the largest 4:3 box that fits.
2. Daily at 375 px: the toolbar ran under the tab bar and the demo button stretched across the screen. Tools became five equal icon buttons, palette rows are 40 px, and the demo button is a small corner chip.
3. Draw at 1440 px: the vote card was clipped by its column. The right column children no longer shrink.

Round 2:

1. Dark mode: tool, frame and brand-mark outlines were `#2A1F3A` and vanished on navy. Cosmetic art now sits on a light `chip` surface in both themes, and the preview scene uses a daytime sticker sky.
2. Daily dig: pinned cards of nearby rounds overlapped on the right wall. Even rounds now pin to the left wall. The shaft below 500 m was empty, so the last layer now extends.
3. Summary: the day list lost its padding and the share-card shaft was squashed into a narrow strip. List padding is fixed, the share card shaft is drawn at its true ratio, and the prompt hides on the summary.

Also fixed: the multiplayer pumpkin was too small at rest (base size raised, 1.6 times at the end), and the header hint text clipped under 1500 px, so it now hides below that width.

Checks: no horizontal scroll at 1440 or 375 in any shot (Light and Dark). Body text contrast is 4.5:1 or more in both themes (see `docs/design/DESIGN.md` section 2). Reduced motion shows the fuse seconds number. Light, Auto and Dark toggle verified under a dark OS setting.

Round 3 (landing page and mode separation, decision S56):

The prototype now opens on `#home`, which the OddSketch logo also opens. Home has one zone each for Daily Dig, Ghost Rooms and Ad Bounties. Each zone has its own scene, a mode tape in its accent colour, a one-line explanation, who and how long, live status and one primary button. The Daily, Draw and Multiplayer screens start with a mode header that repeats the tape and links back home. The billboard house card sits in the open slot of the Ad Bounties billboard scene and stays in the Daily side column.

1. Home at 1440 px: the first layout (Daily tall on the left, the other two stacked on the right) needed 1079 px in an 836 px viewport and pushed the Daily button below the fold. Home now uses three columns with Daily widest, and every zone fits the screen.
2. Ghost Rooms and Ad Bounties scenes were cropped. The pumpkin lost its top, and the billboard lost its legs and its sponsor link. The night scene is redrawn on a wide 420 by 220 canvas. The billboard panels have fixed thumbnail heights, and on phone the billboard scene grows to fit.
3. Mode header at 375 px: "Live room" wrapped into two lines and crowded the "Leave room" link. On phone the header drops the secondary tape text and long copy and does not wrap. Room rows hide the hearts note, so room names no longer truncate.

Also fixed: chips, theme toggle buttons, palette swatches and the logo link are now 44 px tall (they were 38 to 42 px).
Round 4 (home world, submit any time, falling dig):

Home is one drawn landscape again, in the spirit of the first Crayon World home: notebook-paper sky, sun or moon, cloud, kite and one lawn across the page. The modes are places in it, each marked by a flag on a signpost in its accent token. Daily Dig is the dig site with the shaft cut-through, the dig log and "Continue round 3". Ghost Rooms is the row of lit houses with two room tags, the live count and the join buttons. Ad Bounties is the roadside billboard with the live bounty and its reward. Under 1180 px the world runs top to bottom on one continuous ground.

The time-up confirm panel, "not this?" and the list of other guesses are gone. A submit button sits next to the guess bubble the whole time ("Bury it: pizza", "Pass it: bicycle" for the room holder). The timer running out, or a guess outside the theme, fails the round. The pick window is removed from the fuse. The dig is now a canvas physics fall through crayon blocks with cracks, crumbs, shards, sparkles on special blocks, a view kick, zoom and a rolling counter, and the tool splits only at the core.

1. Dig at 1440 px: the 340 px shaft column made the fall look tiny, and the camera showed the whole hole at once. The shaft column widens to 520 px during the dig and fail, and the view zooms to 170 of 300 units and follows the tool. A setup bug also replayed the simulation twice (sounds fired during the timing pass and the tunnel was dug before the fall); the timing pass now runs silently and resets block health.
2. Off-theme submit dug 47 m in the demo: one pizza stroke already reached the full-drawing guess, so the decoy never showed. The guess threshold now needs most of the drawing, and the demo forces the decoy, which fails with "triangle is not in this theme".
3. Ghost Rooms at 375 px: the house tags clipped "Join", and the holder's canvas and "Pass it" button sat below the fold. Phone tags drop the hearts note, the pumpkin and "Your turn!" stamp are smaller, and the round prompt hint uses the body font at 16 px instead of 14 px brush text.

Also fixed: a "scribble here!" doodle fills the empty sky above the dig site, home links on the grass became buttons so purple link text never sits on green, and phone body copy that was 14 px (small text, chat, round lists, item descriptions) is 16 px.

Round 5 (pumpkin pop, shop buy bar, phone room view):

The pumpkin pop is rebuilt on a canvas layer driven by `requestAnimationFrame`. In the last third of the fuse the pumpkin swells past 1.6, wobbles faster and wider, goes from worried to panicked, boils its outline, flings sweat drops, twitches its stem and shows "tik" words that speed up. The pop runs 1.8 s: a 120 ms hit-stop with a white flash, a scribble burst, chunks and seeds that bounce off the screen edges, a "POP!" stamp with overshoot, a shake, doodle smoke, then soot, spiral eyes and a cracked heart on the holder card, and a fresh pumpkin floating in to the next player. Beats are in `docs/design/motion-and-strata.md` section 6. Frames: `dir-2-multiplayer-pop-f1..f3-desktop-light.png`.

On desktop the pumpkin moved into a lane beside the canvas, so the holder's canvas grew from about 220 to 580 px wide. The shop keeps Buy or Equip in view: the desktop "Try it on" panel stays sticky, and phones get a fixed buy bar above the tab bar that also covers sponsor tiers. Room chat on phone sits behind a "Chat" button.

1. The "Off-theme guess (pop)" demo never popped. One wheel stroke already reads as "bicycle", so the demo passed. It now draws a triangle and submits "triangle", which pops.
2. Phone holder view overflowed. The tool row ended 8 px under the tab bar, "Leave room" clipped at the right, and the panicking pumpkin pushed the page to 378 px wide. The header and roster are tighter, the link reads "Leave" on phone, and the room grid clips sideways overflow. "Pass it" now ends at 576 px and the tool row at 742 px, above the tab bar at 744 px.
3. The phone buy bar cut names and labels short ("The Golde...", "Sponsor gi..."). Names may take two lines, and sponsor items drop the price line because the button already says "Sponsor SGD 50". The guess bubble wraps instead of showing "triang...".

Checks at 1440 by 900 and 375 by 812 in Light and Dark: zero console errors and no horizontal scroll. On the phone shop, scrolled to the bottom, the buy bar sits at 660 to 736 px, above the tab bar, and the last line of text clears it. With reduced motion the pop swaps to the popped doodle, the heart fades, and there is no shake or particles.

Round 6: the submit button now shows a disabled "Keep drawing" while the guess confidence is below 0.10, so a first stroke or very little ink reads as a low-confidence guess in the Daily and the room holder view, with a "Low-confidence guess" demo control in both. dir-1.html and dir-3.html are unchosen drafts and still show the old confirm step.

Round 7 (one big hill, rooms as houses, Doodle Requests, full screen):

Home is one big crayon hill again, close to the first Crayon World home. A script draws the ground as one SVG under the places, so the crest always meets the art, the grass reaches every edge, and empty sky or grass takes scribbles. The houses are the live public rooms: one house per room, as many as fit the width, each with a hanging tag ("Wheels of Doom", "5 of 8 · Join") and the whole house as the join link. A signpost beside them carries "Create room" and "Join by code". The pumpkin that hopped between the houses is gone. Mode signs, room tags and the dig tag now share one light label style, with tape and an icon chip in the mode accent instead of flags on poles.

Ad Bounties is now Doodle Requests. Each request has a required one-line description and an optional reference picture, shown on the home notice board and on the Draw tab with the reward and "Draw it". The requester shows small as "Requested by". Home and the Draw tab no longer say ad, sponsor, brand or bounty. The house card button reads "See supporter gifts".

The Daily Dig corner is a dig site set into the hill: the ghost holding the equipped tool beside the hole, a dirt mound, a soft rounded cut-through under the hole with grass on its edge, and a dig tag on a stake. The flag, the hard cut-away box and the "core at 400 m" label are gone. Profile stretches to the screen height, and "Last 7 digs" is a depth chart that grows to fill it.

1. The dig tag wrapped into "Round 3 of / 7" and "New dig / in". The heading class `top` collided with the header rule `.top`, which made it a flex row. It is renamed, and the labels no longer wrap.
2. The shaft was a black box that did not line up with the hole, which made the dig site read as a pasted panel. The hole now has a dirt rim, and the shaft sits under it with rough crayon walls and a crumb floor.
3. At 375 px the page was 381 to 387 px wide. The ground SVG spilled past the edge, and the dig tag was wider than the space next to the ghost. The world clips sideways, the dig art is narrower on phone, and the tag flexes. Request cards also wrapped "Draw it" onto two lines at 1440 px; the button no longer shrinks.

Checks at 1440 by 900, 1920 by 1080 and 375 by 812 in Light and Dark, plus 1024 by 768 and reduced motion: zero console errors and no horizontal scroll. New shots use `-wide` for 1920. The wooden planks use `#241D38` on `#E9C48F` at 9.75:1. The header theme toggle drops its text labels under 1180 px, where it was clipped at 1024 px.

Round 8 (layered hills, dig site without the pit, rooms on the hill):

The home ground is layered rolling hills again, close to the first Crayon World home: a far hill, a darker back hill, a river band, then a lighter front hill. Each crest has a thick dark crayon outline, and the hills carry grass speckles, tufts, flowers and a dirt path. Dark has night greens, a purple far hill and river, a purple rim on each crest and small pumpkins. The underground cut-through under the hole is gone. The dig site is the hole with a dirt rim, the dirt mound, the ghost with its tool, the dig tag and "Continue round 3".

Ghost Rooms is now a village that scales with the number of live public rooms, from 0 to 20. A layout function places the houses for each count: an empty plot with a "For sale" sign at 0, one tagged row up to 6, two rows up to 12 and three smaller rows up to 20 with only the three busiest rooms tagged and a "See all N rooms" tag. Untagged houses carry a roof flag with their player count, and hover or focus shows the tag. Phone shows 4 houses and a "See all N rooms" plank. The Demo controls switch the count live. Shots: `dir-2-home-rooms-<n>-desktop-light.png` for 0, 1, 3, 6, 9, 12, 16 and 20, and `-phone-light` for 0, 6 and 20.

1. The desktop home scrolled by 190 px at 1440 by 900. The ground row was sized as a fraction of the sky row, and the stacked signpost planks made it taller. The ground row now takes its content height, the planks sit side by side, and "See all N rooms" moved into the village tag row.
2. The back and far hills hid behind the signs, so the page still read as one flat band. The far hill now rises into the open sky, the back hill is darker and higher on both sides, and the river sits lower, just above the front crest.
3. The village had four faults. Roof flags sat under neighbouring houses, and back-row houses at 20 rooms were 38 px wide. At 6 rooms one house lost its tag, and tags cut "Wheels of Doom" short. A hover tag could also cover the "See all" tag. Flags now sit above every house, and houses are at least 46 px. Up to 6 rooms, tags alternate high and low across the width at 158 px. A hover tag hides the "See all" tag while it shows.

Checks at 1440 by 900, 1920 by 1080 and 375 by 812 in Light and Dark, plus 1024 by 768 and reduced motion: zero console errors, no horizontal scroll and no desktop scroll. No two visible tags overlap at any count, including while each of the 20 houses is hovered. `docs/design/cosmetics.md` section 5 now says Request and Requester instead of bounty and Brand.
