# Game Design

Three pillars share one engine: a pixel canvas, a stroke recorder, and an in-browser CNN that names doodles.

## Shared engine

| Part         | Rule                                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Canvas       | 320×240 logical pixels, scaled by whole numbers, pixelated rendering                                        |
| Tools        | Pen (thin, thick), eraser, clear, undo; 16 fixed colours; Rainbow Pen is an unlockable cosmetic             |
| Input        | Mouse, pen and touch through pointer events; no image upload, ever                                          |
| Recording    | Each stroke stores points as (x, y, t) plus colour and size; replays play back in 2–3 seconds               |
| Recognition  | Crop to the bounding box, flatten all colours to white on black, downsample to 28×28, run the CNN           |
| Live guesses | The CNN runs about 4 times a second while drawing and shows its top 3 guesses                               |
| Valid answer | Top-1 guess sits inside the prompt's category, with confidence at or above a tuned threshold (start at 0.5) |

## Pillar 1 — Daily Dig (solo)

### Loop

1. The player opens today's prompt, for example "Draw something with wheels".
2. A 3-2-1 countdown starts a 20-second round. The round auto-submits at zero; the player may also submit early.
3. The CNN names the drawing. An off-category or unrecognised drawing scores 0 with no retry.
4. The server stores the client-reported label and confidence unchecked and returns live rarity for today's prompt. Rarity is best-effort.
5. The result screen digs the drawing into the graveyard. Depth comes from rarity.
6. The player copies a spoiler-free share card, then may practise (unranked) or enter today's ad bounty.

### Rarity and depth

Rarity is the share of today's valid submissions that carry the same label. Lower share means deeper burial.

| Share of today's answers | Stratum                              | Depth band |
| ------------------------ | ------------------------------------ | ---------- |
| Above 30%                | Lawn                                 | 0–10 m     |
| 15–30%                   | Topsoil                              | 10–50 m    |
| 5–15%                    | Grave row                            | 50–150 m   |
| 2–5%                     | Catacombs                            | 150–400 m  |
| 0.5–2%                   | Fossil layer (buried dead tech)      | 400–900 m  |
| Below 0.5%               | Molten core                          | 900 m+     |
| Unrecognised             | Lost in the fog (stays above ground) | 0 m        |

Depth in metres interpolates inside each band, so players compare exact numbers. Depth also equals daily points.

### Share card

Text first, image optional. It never names the label.

```text
OddSketch #12 ⛏️ 412 m — Fossil layer
🟩🟫🟫⬛🦴
oddsketch.app (placeholder domain)
```

### Streaks

A streak counts consecutive days with a ranked submission. A 0-point fail still keeps the streak.

## Pillar 2 — Ghost Rooms (multiplayer)

### Match rules

1. The host picks a category set and settings, then starts the match.
2. A ghost token passes between living players in turn order.
3. The holder draws something in the current category before their fuse burns out. Everyone else watches the strokes and the live guesses.
4. A valid, unused answer passes the ghost on and earns points. Rarer answers earn more.
5. A burnt fuse costs a life. Players at zero lives become spectators.
6. Each accepted answer becomes a tombstone. Nobody may reuse it this match.
7. The match ends at last ghost standing or at max points (see Q5 in the decisions log).

### Host settings

| Setting                 | Default           | Range                                  |
| ----------------------- | ----------------- | -------------------------------------- |
| Category                | Rotating          | Fixed or rotating from the prompt list |
| Starting fuse           | 15 s              | 8–30 s                                 |
| Fuse shrink             | −1 s per full lap | 0 to −3 s, floor 6 s                   |
| Lives                   | 2                 | 1–5                                    |
| Points to regain a life | 300               | Off, or 100–1000                       |
| Max points (win)        | Off               | Off, or 500–5000                       |
| Visibility              | Public            | Public or private                      |
| Max players             | 8                 | 2–8                                    |

### Room points

A valid answer earns 100 points, plus a rarity bonus. The bonus uses the answer's all-time rarity across daily data, scaled 0–200.

### Chat

Text chat runs throughout the match. Messages are rate-limited to one per second and pass a profanity filter. Answer labels in chat are not hidden, since spectators see the guesses anyway.

## Pillar 3 — Ad Bounties and Billboard

### Campaign lifecycle

Draft → Live (accepting drawings) → Voting → Closed → Pinned.

A campaign has a brand name, a one-line brief, a link, a prize line, a start, an end, and a number of billboard slots.

### Player loop

1. A player who has linked an account opens a live campaign and draws a 30-second ad.
2. Moderation screens it. Approved drawings enter the voting pool.
3. Any linked player votes in 1v1 duels: left or right, or skip.
4. Elo ranks the pool. When voting closes, the top drawings take the campaign's billboard slots.
5. The billboard shows pinned ads. Hover or long-press replays the drawing; click opens the sponsor link.
6. Winners get points and, if the campaign has one, a real prize claim.

### Billboard

A fixed grid of slots in three sizes (1×1, 2×1, 2×2). Each slot shows the ad, the brand name and the artist's handle. A report button sits on every ad.

## Points economy

| Source                 | Points               |
| ---------------------- | -------------------- |
| Daily dig              | Depth in metres      |
| Daily streak bonus     | +50 per 7-day streak |
| Room answer            | 100 + rarity bonus   |
| Room win               | +250                 |
| Ad entry approved      | +50                  |
| Ad pinned to billboard | +500                 |

| Sink       | Item                                                                                          |
| ---------- | --------------------------------------------------------------------------------------------- |
| Characters | Ghost avatars shown in rooms and on the billboard credit (skeleton, pumpkin, wisp, mummy cat) |
| Pens       | Rainbow Pen, Glow Pen, Bone Pen                                                               |
| Frames     | Share-card and profile frames                                                                 |

Real-life prizes never cost points. They come only from winning a sponsor campaign.
