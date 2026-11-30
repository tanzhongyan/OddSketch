# Game Design

Three pillars share one engine: a pixel canvas, a stroke recorder, and an in-browser CNN that names doodles.

## Shared engine

| Part         | Rule                                                                                                                                                                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canvas       | 320×240 logical pixels, scaled by whole numbers, pixelated rendering                                                                                                                                                                                            |
| Tools        | Pen (thin, thick), eraser, clear, undo; 16 fixed colours; pen trails are unlockable cosmetics                                                                                                                                                                   |
| Input        | Mouse, pen and touch through pointer events; players never upload images. A Request's reference picture is supplied by staff and is display only                                                                                                                |
| Recording    | Each stroke stores points as (x, y, t) plus colour and size; replays play back in 2–3 seconds                                                                                                                                                                   |
| Recognition  | Crop to the bounding box, flatten all colours to white on black, downsample to 28×28, run the CNN                                                                                                                                                               |
| Live guesses | The CNN runs about 4 times a second while drawing and shows its top guess                                                                                                                                                                                       |
| Submit       | The button `Bury it: <top guess>` submits the current top guess at any moment. It is disabled on an empty canvas and shows "Keep drawing" while the top guess is below `CONFIRM_CONFIDENCE_MIN` (0.10). There is no list of alternatives and no "none of these" |
| Valid answer | The submitted label is in the theme's class list, with confidence at or above `CONFIRM_CONFIDENCE_MIN` (0.10)                                                                                                                                                   |

## Pillar 1 — Daily Dig (solo)

A run is 7 rounds. Everyone gets the same 7 themes on the same UTC day, and the day resets at 00:00 UTC. A run digs one shaft: each round adds metres, and the core waits at 400 m.

### Loop

1. The player opens today's run and sees the first of 7 themes, for example "Down on the farm".
2. A 3-2-1 countdown starts a 20-second round. The round ends when the player submits or at zero.
3. While drawing, the AI shows its top guess and the button `Bury it: <top guess>` submits it at any moment. The player never picks from a list. If the 20 seconds end with no submit, the round fails. Each round takes one submit.
4. The dig animation breaks blocks with the equipped tool down to this round's depth (see `docs/design/motion-and-strata.md`). A submitted label that is in the theme's class list at `CONFIRM_CONFIDENCE_MIN` or more digs its fixed tier. Anything else is a fail round.
5. "What others drew" shows how many players drew each label in this round's theme. It is social info and never changes a score.
6. After round 7 the end-of-day summary shows the shaft with the 7 drawings at their depths, the total in metres, the layer reached and a share card. There is no separate Results screen.
7. The player copies the share card, then may practise (unranked), answer a Doodle Request in Draw, or come back tomorrow. One ranked run a day; the server keeps one row per player, date and round.

A fail round scores 0 m. It has one of two causes: the timer ended with no submit (Outcome `timed_out`), or the player submitted a top guess that is not in the theme's class list (Outcome `off_theme`). A successful round has Outcome `confirmed`. The client shakes the screen, scribbles a cross over the hole and shows "Nothing dug up". The round is stored with its label (null for a timeout) and 0 m.

### Fixed rarity and depth

Rarity is fixed in advance. Each theme lists its classes, and each class has one tier in that theme. A class can have a different tier in another theme. Tiers come from an offline pipeline described in `.kiro/specs/daily-dig/prompt-themes.md`, and the game never recomputes them. Points equal metres.

| Tier | Name      | Metres | Meaning inside a theme         |
| ---- | --------- | ------ | ------------------------------ |
| 1    | Crumb     | 4      | What most people draw first    |
| 2    | Pebble    | 8      | Common                         |
| 3    | Nugget    | 15     | Uncommon                       |
| 4    | Crystal   | 28     | Rare                           |
| 5    | Relic     | 45     | Very rare                      |
| 6    | Moonstone | 70     | The answer almost nobody draws |

Depth adds up over the 7 rounds and is read against nine layers. The core is a jackpot: seven Moonstones give 490 m and the core starts at 400 m.

| Layer       | Depth (m)  |
| ----------- | ---------- |
| Sunny Lawn  | 0 to 10    |
| Wormy Soil  | 10 to 40   |
| Root Tangle | 40 to 80   |
| Junk Drawer | 80 to 130  |
| Clay Cellar | 130 to 190 |
| Bone Attic  | 190 to 250 |
| Gem Pocket  | 250 to 310 |
| Gold Vein   | 310 to 400 |
| Candy Core  | 400 and up |

A total on a boundary belongs to the deeper layer. The art, decorations and animation of each layer are in `docs/design/motion-and-strata.md`.

### Share card

A 1080×1350 image plus a plain-text strip. Both show the day number, total metres, the layer reached, the shaft with 7 drawing thumbnails at depth and one tier-coloured square per round. They never show a label, a theme or a prompt.

```text
OddSketch Daily Dig #14 · 187 m · 🟫🟫⬜🟦🟨🟫⬜
```

Squares: Crumb 🟫, Pebble ⬜, Nugget 🟨, Crystal 🟦, Relic 🟧, Moonstone 🟪, fail ⬛.

### Streaks

A streak counts consecutive UTC days with at least one ranked round submitted. A day of 0 m still keeps the streak.

## Pillar 2 — Ghost Rooms (multiplayer)

### Match rules

1. The host picks a category set and settings, then starts the match.
2. A ghost token passes between living players in turn order.
3. The holder draws something in the current category and submits it with `Bury it: <top guess>` before their fuse burns out. A submit that is off prompt or a tombstone is rejected, the fuse keeps burning and the holder can keep drawing and submit again; unlike the daily round, which takes one submit, a room turn takes as many tries as the fuse allows. The fuse shows as a crayon pumpkin balloon that inflates, wobbles, sweats red in the last third and pops on the holder; it shows no seconds number unless the player prefers reduced motion. Everyone else watches the strokes and the live guesses.
4. A valid, unused submit passes the ghost on and earns points. Rarer answers earn more.
5. A fuse that burns out with no accepted submit costs a life, with no extra time to pick. Players at zero lives become spectators.
6. Each accepted answer becomes a tombstone. Nobody may reuse it this match.
7. The match ends when one or zero players hold hearts, or at max points if the host set one (decisions S35). Surviving a lap earns points that can heal a heart. Wins are tracked for linked players only.

### Host settings

The typed schema with bounds is in `.kiro/specs/room-settings-and-rules/requirements.md`. Settings lock when the match starts. Defaults are proposals (decisions A14).

| Setting                | Default                  | Range                |
| ---------------------- | ------------------------ | -------------------- |
| Visibility             | Public                   | Public or private    |
| Max players            | 8                        | 2–8                  |
| Starting hearts        | 2                        | 1–5                  |
| Max hearts             | 3                        | Starting hearts to 5 |
| Fuse                   | 15 s                     | 8–30 s               |
| Fuse shrink            | −1 s per full lap        | 0 to −3 s, floor 6 s |
| Points to heal a heart | 300                      | Off, or 100–1000     |
| Max points (win)       | Off                      | Off, or 500–5000     |
| Category pool          | All room-eligible themes | One or more themes   |
| Chat                   | On                       | On or off            |

### Room points

A valid answer earns 100 points, plus a rarity bonus from the fixed tier of the answer in the room's current theme: Crumb 0, Pebble 40, Nugget 80, Crystal 120, Relic 160, Moonstone 200.

### Chat

Text chat runs throughout the match. Messages are rate-limited to one per second and pass a profanity filter. Answer labels in chat are not hidden, since spectators see the guesses anyway.

## Pillar 3 — Doodle Requests and Billboard (the Draw tab)

The Draw tab holds Doodle Requests: players draw what a Request asks for, vote in duels and see the billboard (decision S58). Player-facing copy on the home page and the Draw tab never uses the words ad, ads, advert, sponsor, brand or bounty.

### Request lifecycle

Draft → Live (accepting drawings) → Voting → Closed → Pinned.

A brand or the team creates a Request in the admin console. A Request has a short description (plain text, at most `REQUEST_DESCRIPTION_MAX_CHARS`, default 140 characters), an optional reference picture, an optional fictional requester name with an optional link, a reward cosmetic, a start, an end, and a number of billboard slots. The requester name shows small beside the Request ("Requested by Grave Grounds Coffee"). The winning drawings appear on the billboard, which gives a requester its credit. The picture is an image the requester supplies, moderated like other images (decision A5) and shown beside the canvas.

### Player loop

1. A player who has linked an account opens a live Request, reads the description, looks at the reference picture if there is one, and draws a 30-second answer.
2. Moderation screens it. Approved drawings enter the voting pool.
3. Any linked player votes in 1v1 duels: left or right, or skip.
4. Elo ranks the pool. When voting closes, the top drawings take the campaign's billboard slots.
5. The billboard shows pinned drawings. Hover or long-press replays the drawing; a click opens the requester's link when the Request has one.
6. Winners get points and the campaign's reward cosmetic.

### Billboard

A fixed grid of slots in three sizes (1×1, 2×1, 2×2). Each slot shows the drawing, the artist's handle and, when the Request has a requester name, "Requested by `<name>`" in small type. A report button sits on every drawing.

## Points economy

| Source                              | Points               |
| ----------------------------------- | -------------------- |
| Daily dig                           | Metres of each round |
| Daily streak bonus                  | +50 per 7-day streak |
| Room answer                         | 100 + rarity bonus   |
| Room win                            | +250                 |
| Request entry approved              | +50                  |
| Request drawing pinned to billboard | +500                 |

| Sink       | Item                                                                                |
| ---------- | ----------------------------------------------------------------------------------- |
| Tools      | Spade, spoon, pickaxe, drill and jackhammer styles that break the blocks in the dig |
| Characters | Ghost and critter avatars shown in rooms and on the profile                         |
| Pens       | Trail effects for the pen                                                           |
| Frames     | Profile frames                                                                      |

Catalogue names, prices and rarities are in `docs/design/cosmetics.md`. Points buy cosmetics only. There are no real-life prizes and no points-to-money rate.
