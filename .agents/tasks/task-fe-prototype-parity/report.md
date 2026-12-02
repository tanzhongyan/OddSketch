# Prototype parity report

The goal was to make the built UI follow `docs/design/prototypes/dir-2.html` (Crayon World). All shots sit in `.agents/tasks/task-fe-prototype-parity/shots/`, which is git-ignored. Every screen has four shots: `375-light`, `375-dark`, `1440-light` and `1440-dark`. Paths below name the `1440-light` file. Swap the suffix to open the others.

- `proto/` holds the prototype, captured through its Demo controls.
- `before/` holds the built app before FEAT-002 to FEAT-004.
- `after/` holds the built app after FEAT-004. It was captured with `SHOTS_BUILT=after SHOTS_MOTION=1 node scripts/visual-capture.mjs built`, against `next dev` on 3000 and `make mock-rooms` on 8788.

I reviewed every `after` shot at 375 in both themes and at 1440 in dark, plus 1440 light for Shop and Profile.

## Screens

| Screen                   | Prototype                                 | Before                                   | After                                   |
| ------------------------ | ----------------------------------------- | ---------------------------------------- | --------------------------------------- |
| Home                     | `proto/home-1440-light.png`               | `before/home-1440-light.png`             | `after/home-1440-light.png`             |
| Daily start              | `proto/daily-dig-1440-light.png`          | `before/daily-start-1440-light.png`      | `after/daily-start-1440-light.png`      |
| Daily drawing            | `proto/daily-draw-1440-light.png`         | `before/daily-draw-1440-light.png`       | `after/daily-draw-1440-light.png`       |
| Daily with a guess       | `proto/daily-offtheme-1440-light.png`     | `before/daily-draw-guess-1440-light.png` | `after/daily-draw-guess-1440-light.png` |
| Daily dig result         | `proto/daily-dig-1440-light.png`          | `before/daily-result-1440-light.png`     | `after/daily-result-1440-light.png`     |
| Daily "What others drew" | `proto/daily-summary-1440-light.png`      | none (new state)                         | `after/daily-others-1440-light.png`     |
| Rooms list               | `proto/home-1440-light.png` (house signs) | `before/rooms-1440-light.png`            | `after/rooms-1440-light.png`            |
| Room lobby               | `proto/multi-holder-1440-light.png`       | `before/rooms-lobby-1440-light.png`      | `after/rooms-lobby-1440-light.png`      |
| Room created (host)      | `proto/multi-holder-1440-light.png`       | `before/rooms-created-1440-light.png`    | `after/rooms-created-1440-light.png`    |
| Match, holder            | `proto/multi-holder-1440-light.png`       | `before/rooms-holder-1440-light.png`     | `after/rooms-holder-1440-light.png`     |
| Match, watcher           | `proto/multi-spectator-1440-light.png`    | `before/rooms-watcher-1440-light.png`    | `after/rooms-watcher-1440-light.png`    |
| Requests list            | `proto/draw-requests-1440-light.png`      | `before/board-1440-light.png`            | `after/board-1440-light.png`            |
| One Request              | `proto/draw-board-1440-light.png`         | `before/board-campaign-1440-light.png`   | `after/board-campaign-1440-light.png`   |
| Draw a Request           | `proto/draw-draw-1440-light.png`          | `before/board-draw-1440-light.png`       | `after/board-draw-1440-light.png`       |
| Vote                     | `proto/draw-vote-1440-light.png`          | `before/board-vote-1440-light.png`       | `after/board-vote-1440-light.png`       |
| Shop, tools              | `proto/shop-tools-1440-light.png`         | `before/shop-1440-light.png`             | `after/shop-1440-light.png`             |
| Shop, sponsor gifts      | `proto/shop-sponsor-1440-light.png`       | none (new shot)                          | `after/shop-sponsor-1440-light.png`     |
| Profile, linked          | `proto/profile-linked-1440-light.png`     | `before/profile-1440-light.png`          | `after/profile-1440-light.png`          |
| Profile, guest           | `proto/profile-guest-1440-light.png`      | none (new shot)                          | `after/profile-guest-1440-light.png`    |

## What FEAT-004 changed

### Shop

- Desktop: a sticky "Try it on" sticker sits on the left. Its scene shows the selected item on the player, on a hill, with the pen swatch and the framed portrait. Below the scene are the item name, its description, one action button and the "never change score" line.
- The heading row has `Shop` and "You have N pts". Purple Tools, Characters, Pens and Frames chips switch the grid.
- Each card has art on a chip tile, the name, a rarity chip (Starter, Common, blue Rare, violet Epic, yellow Legendary), Halloween, Request and gold Sponsor chips, the description, and the price or status. A selected card gets a purple outline.
- The gold sponsor card lists SGD 5, 15 and 50 tiers with art, the tier in the pixel font, a description and a Sponsor button.
- Phone: the preview turns into a compact card at the top, and a buy bar sits above the tab bar.
- The item art comes from the prototype's own SVG drawings, one file per cosmetic in `public/cosmetics/` (33 files).
- The rarity chip colours are new tokens (`rarity-common`, `rarity-rare`, `rarity-epic`, `rarity-legendary`, `rarity-ink`). They are listed in DESIGN.md section 2 and pass contrast in both themes.

### Profile

- Left: the avatar sticker. It shows the framed character with the tool on a hill, the handle, the link line ("Linked to Google · progress is saved" or "Guest player · progress stays on this device"), a 2 by 2 grid of equipped slots, and "Change in shop".
- Right, top: stat stickers in the pixel font for Daily streak, Total depth, Best dig and Points. Linked players also get Multiplayer wins.
- Right, middle: the "Last 7 digs" bar chart.
- Right, bottom: the dashed "Wins are saved" note for linked players. Guests get the "Save your bones" link card here instead.

## Remaining differences and why

| Screen        | Difference                                                                                                                                                        | Reason                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Profile       | Bars are coloured by the deepest layer reached that day (stratum colours). The prototype colours them by the rarest tier found. The caption says "deepest layer". | `daily.history` returns `layer` per day but no tier. Colouring by tier needs a contract change.                                    |
| Profile       | The guest note is the shared "Save your bones" card with Google and Discord buttons. The prototype uses "Link an account to keep wins".                           | It reuses the existing link card and its tested flow. The copy is a one-line change if the owner wants the prototype wording.      |
| Profile       | "Total depth" adds up the last 30 days of history, not all time.                                                                                                  | The profile reads `daily.history(30)`. No all-time total exists in the contract.                                                   |
| Shop, Profile | In dark mode the scene sky is the night `sky-scene` token. The prototype keeps a light blue sky there.                                                            | DESIGN.md defines a dark value for `sky-scene`. Matching the prototype needs a design call on the token.                           |
| Shop          | Sponsor buttons show a toast saying checkout is not open yet. Guests get "Link an account first".                                                                 | No sponsor checkout route exists yet. The prototype also only shows a toast.                                                       |
| Shop          | The balance is 520 pts. The prototype shows 2,340 or 8,340.                                                                                                       | The fixture balance stays at 520 because the e2e buy flows depend on it.                                                           |
| Shop          | Request reward items (Espresso Auger, Spoke Pick) come from a copy table keyed by item id.                                                                        | The cosmetics contract has no description, season or Request reward field. Descriptions follow `docs/design/cosmetics.md`.         |
| Rooms list    | The public room list stays in a centred column. The prototype shows rooms as house signs on the hill.                                                             | The house signs live on Home (FEAT-002). The `/rooms` list was not redesigned.                                                     |
| Rooms, phone  | Chat sits below the match. The prototype opens it as a sheet.                                                                                                     | Not built in FEAT-003.                                                                                                             |
| Daily         | The shaft does not pin earlier rounds' drawings.                                                                                                                  | `RunResult` carries no drawing.                                                                                                    |
| Daily result  | The `after` result shot catches the dig mid-animation (0 m, "Tap anywhere to skip").                                                                              | The shot is taken during motion so the dig scene shows at all. With reduced motion, the result skips past the dig in about 300 ms. |
| Requests      | Request cards have no reference picture.                                                                                                                          | Requests have no reference picture field yet.                                                                                      |
| Shell         | No sound toggle.                                                                                                                                                  | No SFX system exists.                                                                                                              |
| All, dev only | The Next dev indicator ("N") covers the Daily tab on phones.                                                                                                      | It only appears under `next dev`.                                                                                                  |
| Rooms watcher | The theme segment shows Auto in the watcher's dark shot.                                                                                                          | The watcher is a second browser context that the capture script does not seed with a theme. The page still renders dark.           |

## Verification

- `make check` exits 0.
- `bunx playwright test` passes all 56 tests against `next dev` and the mock rooms server.
- `make e2e` cannot run here because it tries `playwright install --with-deps chromium`, which needs network and root. The headless shell is already installed, so the specs run directly.
- The old `board.spec` "admin area is a plain 404" failure is fixed. `src/app/admin/loading.tsx` made `next dev` stream a 200 before `notFound()` ran. That file is removed, and `/admin` now answers 404.
