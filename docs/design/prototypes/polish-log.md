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
