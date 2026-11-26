# Design Spec for the Three Directions

Shared input for every direction. It says what each screen must say, not how it looks.

## Project

OddSketch is a web game for Kiroween 2026, Resurrection category. It brings back handheld doodle chat and 90s paint software. Players draw on a pixel canvas, and an in-browser AI names the doodle. The rarer the answer, the deeper it is buried in a graveyard.

## Audience and context

- Casual players aged 16–35, mostly on phones, playing a one-minute daily ritual between other things.
- Friend groups on desktop, who play party rooms while on a call.
- Hackathon judges with five minutes, who must get it in three seconds.

## Emotional tone

Nostalgic, tactile and a bit silly. It should feel like pulling an old handheld out of a drawer, finding it still works, and finding that it now has a ghost in it. Spooky stays charming, never gory.

## Output format (identical across directions)

- One self-contained HTML file per direction. Google Fonts are allowed; inline everything else. No external images.
- Two screens in the same file, switched by tabs or hash links that really work: **Home hub** (default) and **Daily result**.
- Both screens are real responsive pages, checked at 1440×900 and 375×812.
- **Full-screen rule:** no boxed card layouts. Each screen is a full-bleed game world that fills the viewport at every size. UI floats over the scene as a light game HUD: a title, a big call to action, small corner buttons. The scene recomposes per viewport rather than shrinking into a box.
- **It must feel like a video game:** continuous ambient animation (drifting clouds, bats, fireflies, a bobbing ghost, swaying grass, twinkling stars), responsive hover and press feedback, and a staged entrance. On the result screen, the drawing visibly sinks or is dug down through the strata to its depth, with a count-up of the metres. Honour prefers-reduced-motion by freezing ambient loops.
- Secondary content (rooms, billboard, stats, what others drew) lives inside the world: as objects in the scene, a slide-in drawer or panel, or further down the scroll. It never becomes a grid of cards.
- Body text at least 14 px (16 px on phone), labels at least 12 px, body contrast at least 4.5:1, tap targets at least 44 px.

## Content (use exactly; this is sample data for the mockup)

### Home hub

- Brand: OddSketch
- Nav: Today, Rooms, Board, Crypt. Settings: sound toggle, Haunted skin toggle.
- Player: handle "Moody Teapot 4821", 6-day streak, 2,340 points.
- Today's dig: "OddSketch #12 · Thu 26 Nov". Prompt: "Draw something with wheels". 20 seconds, one ranked try. 18,204 diggers so far. Primary action: "Start digging".
- Next prompt in 07:42:19.
- Ghost rooms: 38 rooms live. Two public rooms listed: "Midnight Snacks" (Food, 5/8, playing) and "Wheels of Doom" (With wheels, 2/8, waiting). Actions: "Join by code", "Create room".
- Billboard strip: three pinned ads (drawn doodles) from fictional brands: Grave Grounds Coffee, Bonebreak Bikes, Mothball Laundromat. Each credits an artist handle. One live bounty: "Bonebreak Bikes: draw our bike in 30 s. Prize: a real bike. Ends in 2d 4h."

### Daily result

- The player's drawing: a pixel unicycle in 2–3 palette colours, drawn programmatically onto a 320×240 canvas.
- AI says: "Unicycle", confidence 78%.
- 1.4% of diggers drew Unicycle.
- Buried at 612 m: Fossil layer.
- Strata from top: Lawn, Topsoil, Grave row, Catacombs, Fossil layer (with buried dead tech: a flip phone, a floppy disk, a cassette, a virtual pet), Molten core. The player's drawing sits at its depth.
- What others drew: Car 34%, Bicycle 22%, Bus 11%, Truck 9%, Skateboard 6%, Train 5%, Wheelchair 3%, Unicycle 1.4%, others 8.6%.
- Share card preview: "OddSketch #12 ⛏️ 612 m — Fossil layer", strata emoji row, the site URL. It never shows the label.
- Actions: "Copy share card", "Practise (unranked)", "Draw an ad for Bonebreak Bikes".
- Streak now 7 days; +612 points, plus a +50 streak bonus.

## Constraints

- Original look: no console shell, OS chrome, logos or fonts copied from Nintendo, Microsoft or Krillion.
- The drawing palette has 16 fixed colours; only UI chrome must pass contrast.
- Two themes: Daylight and Haunted. Each direction leads with one and shows a working toggle to the other.
- The canvas, or the drawing itself, is the hero on any screen that has one.
- Draw everything with code: CSS, SVG or canvas pixel art. No emoji used as icons in the UI chrome; emoji appear only in the share-card text.

## Signature element (all directions)

A graveyard cross-section strata strip. It appears on the result screen and, in some form, on the home hub.
