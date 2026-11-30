# Prototype Brief

This is the brief for the three draft directions. The owner chose dir-2 (Crayon World); [DESIGN.md](../DESIGN.md) is the baseline for all screens and assets now.

Shared input for the three direction prototypes. It says what each screen must show, not how it looks. The owner picks one direction; it then becomes the baseline in `docs/design/DESIGN.md`, and cosmetics, animations and sound effects follow it.

## Project

OddSketch is a web drawing game for Kiroween 2026, Resurrection category. It brings back handheld doodle chat and 90s paint programs. Players doodle, an in-browser AI names the doodle, and the rarer the answer, the deeper it is buried in the graveyard.

## Audience

- Casual players aged 16 to 35, mostly on phones, playing a one-minute daily ritual.
- Friend groups on desktop, playing party rooms while on a call.
- Hackathon judges with five minutes, who must get it in three seconds.

## Tone

Nostalgic, tactile and a bit silly. Spooky stays charming, never gory.

## Output format (identical across directions)

- One self-contained HTML file per direction: `dir-1.html`, `dir-2.html`, `dir-3.html`. Google Fonts are allowed; everything else is inline. No external images.
- Five screens in one file, switched by hash links that work (`#home`, `#draw`, `#room`, `#result`, `#shop`), plus a small screen switcher that a reviewer can find.
- Every screen is a real responsive page, checked at 1440×900 and 375×812, with no horizontal scroll.
- Full-bleed game world on every screen; UI floats over it as a light HUD. No grids of boxed cards.
- It feels like a video game: ambient animation, hover and press feedback, a staged entrance. `prefers-reduced-motion` freezes ambient loops and makes the fuse step once a second.
- Body text at least 14 px (16 px on phone), labels at least 12 px, body contrast at least 4.5:1, tap targets at least 44 px.
- Draw everything with code (CSS, SVG or canvas). No emoji as UI icons; emoji appear only in share-card text.
- Original look: nothing copied from Nintendo, Microsoft or Krillion, including handheld shells, green LCD screens, OS window chrome or paint-program toolbars.
- Three themes, Light, Dark and Auto. Auto follows the system and is the default. Each direction leads with one and has a working toggle for the others.

## Fixed product rules the screens must respect

- The drawing canvas is 320×240 logical pixels, 4:3, scaled up with nearest-neighbour so strokes stay aliased. On the draw and room screens it is the largest 4:3 box that fits; toolbar, timer and confirm controls stay visible without scrolling at 375 px.
- 16 fixed palette colours, two pen sizes, eraser, undo, clear. The palette is the same in both themes; only UI chrome changes.
- While drawing, the AI shows only its top guess, for example "Ghost says: bicycle". When the canvas is empty, nothing is shown.
- Next to the live guess sits an always-available submit button with the top guess, "Bury it: bicycle" in the Daily and "Pass it: bicycle" in rooms. It is disabled as "Draw something" on an empty canvas and as "Keep drawing" while the guess confidence is below the minimum. There is no time-up confirm, no "not this?" link, no alternatives and no "none of these".
- Cosmetics are visual only: tools, characters, pens and frames. There are no real-world prizes anywhere.
- No ad-block messages. A billboard slot with no ad shows a house card: "The billboard keeps OddSketch free. Supporters get an exclusive cosmetic."

## Content (sample data; use exactly)

### Home (`#home`)

- Brand: OddSketch. Nav tabs: Daily, Draw, Multiplayer, Shop, Profile. Sound toggle, theme toggle.
- Player: "Moody Teapot 4821", equipped character Blobby, 6-day streak, 2,340 points.
- Today's dig: "OddSketch #17 · Tue 1 Dec". Prompt: "Draw something with wheels". 20 seconds, one ranked try. 18,204 diggers so far. Primary action: "Start digging". Next prompt in 07:42:19.
- Ghost Rooms: 38 rooms live. "Midnight Snacks" (Food, 5/8, playing) and "Wheels of Doom" (With wheels, 2/8, waiting). Actions: "Join by code", "Create room".
- Billboard: two pinned ads from fictional brands, Grave Grounds Coffee by @pixel_marrow and Bonebreak Bikes by @crypt_kitten, plus one house card in the third slot. Live bounty: "Bonebreak Bikes: draw our bike in 30 s. Reward: Spoke Pick tool. Ends in 2d 4h."

### Draw (`#draw`, the daily round)

- Prompt "Draw something with wheels", a 20-second timer at 0:07 left.
- A canvas with a half-drawn bicycle in 2 or 3 palette colours, drawn by code.
- Toolbar: 16 colours, thin and thick pen, eraser, undo, clear.
- Live guess: "Ghost says: bicycle", with the "Bury it: bicycle" button beside it.

### Room (`#room`, Wheels of Doom mid-match)

- Room code GRVE, public, 5 players, settings chip: 2 lives start, 3 max, 15 s fuse, heal every 300 points.
- Players in turn order, each with equipped character, hearts and points: Moody Teapot 4821 (holding, 2 hearts, 450), Spooky Kettle 1203 (3, 620), Hollow Moth 9 (1, 180), Wren of Bones (2, 300), Damp Lantern 77 (0, out, shown as a tombstone).
- The fuse: very visible, 4 s left of 13, in its last third so it shows the warning state. It need not be a potato; it can be a candle, a ghost or anything themed.
- The holder's canvas with strokes in progress, the live guess "Ghost says: truck", and the prompt "With wheels". Used answers this match as tombstones: car, bus, skateboard.
- Room chat with three short lines.
- Toast for an event: "Hollow Moth 9 survived a lap +50".

### Result (`#result`, daily)

- The player's drawing: a pixel unicycle, drawn by code.
- Confirmed: "Unicycle", 78%. 1.4% of diggers drew Unicycle. Buried at 612 m: Fossil layer.
- Strata from top: Lawn, Topsoil, Grave row, Catacombs, Fossil layer (with buried dead tech: flip phone, floppy disk, cassette, virtual pet), Molten core. The drawing visibly sinks to its depth while the metres count up. The player's equipped Wobble Spade digs the hole.
- What others drew: Car 34%, Bicycle 22%, Bus 11%, Truck 9%, Skateboard 6%, Train 5%, Wheelchair 3%, Unicycle 1.4%, others 8.6%.
- Share card: "OddSketch #17 ⛏️ 612 m · Fossil layer", strata emoji row, site URL. It never shows the label.
- Actions: "Copy share card", "Practise (unranked)", "Draw an ad for Bonebreak Bikes". Streak now 7 days; +612 points plus a +50 streak bonus.

### Shop (`#shop`, cosmetics)

- Balance 2,340 points. Tabs: Tools, Characters, Pens, Frames.
- Tools: Wobble Spade (owned, equipped), Big Spoon (300), Pointy Pete (800), Twirly Drill (1,100), Spoke Pick (bounty reward, locked), The Golden Spoon (sponsor exclusive).
- Characters: Blobby (owned, equipped), Lil Cloud (300), Toast Ghost (400), Teacup Boo (800).
- Pens: Plain Crayon (owned), Crumbs (350), Wobble Worm (800).
- Frames: Doodle Box (owned), Washi Tape (300), Sticker Sheet (700).
- A preview area that shows the selected item on the player's character, with "Buy for 900" and "Equip".
- A sponsor strip: "Sponsor OddSketch: SGD 5, 15 or 50, one-off. Each tier unlocks an exclusive cosmetic. No gameplay advantage."

## Signature element (all directions)

A cross-section strata strip. It appears on the result screen and, in some form, on the home screen.

## What the owner judges

How cosmetics (tool, character, pen, frame), the fuse and the dig animation look and move in this world, because those are the assets drawn next.
