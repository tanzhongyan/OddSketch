# Brief

## Problem and user

| Field          | Content                                                                                                                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Problem        | Daily web games are word or number puzzles. Nothing lets casual players doodle, and doodle chat died with handheld consoles.                   |
| Primary user   | Casual players aged 16–35 who play a daily game on their phone and share results in group chats.                                               |
| Secondary user | Friend groups who want a quick party game in a browser tab, no install.                                                                        |
| Third user     | Brands that want playful, crowd-made drawings instead of ignored banners.                                                                      |
| Today          | Players use Wordle-style dailies, skribbl.io or Gartic for parties, and Krillion for rarity guessing. None mix drawing, AI judging and rarity. |

## Hypothesis

If we build a daily run of seven 30-second rounds where an in-browser AI judges each doodle and a fixed rarity tier sets the depth, then casual players will return daily and share their dig depth.

If we let those players answer Doodle Requests (a short description and an optional picture, posted by a brand or the team) and vote on the drawings, then requesters get drawings people actually look at.

## Stage

`poc` — a 9-day hackathon validation run, three builders, Kiroween 2026 Resurrection category.

## North-star and inputs

| Metric     | Definition                                                    |
| ---------- | ------------------------------------------------------------- |
| North-star | Daily diggers: unique players who submit a ranked daily round |
| Input 1    | Share rate: share-card copies divided by daily diggers        |
| Input 2    | Room matches started per day                                  |
| Input 3    | Request votes cast per day                                    |

## Activation event

The player sees their first dig result: the AI named their drawing, and the shaft shows how deep it went.

## Kill criteria

During the judging window, fewer than 30% of first-time players reach the activation event. Alternatively, the share rate stays below 10%. We review once the judging window closes.

## Monetisation

| Model                     | Who pays                                                                                 | Hackathon state                                     |
| ------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Sponsored Doodle Requests | Brands fund a Request (description, optional picture) and a cosmetic reward              | Seeded with fictional brands; rewards are cosmetics |
| Direct billboard box      | Brands buy a slot, hand-drawn or "Ghost Artist" drawn                                    | Pitch only, not built                               |
| Cosmetics and power-ups   | Players spend earned points on them; sponsors buy exclusives that come with bonus points | Built; points are never sold on their own           |

## Top 3 risks

| Risk                                                                        | Test                                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The in-browser CNN misreads pixel-palette doodles, so the game feels unfair | Day-1 spike S1 in tech-stack.md (pass bars listed there)                            |
| Three pillars in 9 days ships three half-built things                       | Day-5 checkpoint: each pillar demoable end to end, or cut its P1 rows               |
| Realtime strokes lag or blow the free tier                                  | Day-1 spike: 8 clients in one room for 5 minutes; measure latency and message count |
