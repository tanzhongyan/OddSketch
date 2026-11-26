# Experience

## Surfaces

| Surface                          | State        | Notes                                                        |
| -------------------------------- | ------------ | ------------------------------------------------------------ |
| Web app (phone, tablet, desktop) | In           | The only player surface                                      |
| Landing page                     | Out          | The home screen is the landing; judges play within one click |
| Admin                            | In (minimal) | Moderation queue and campaign seeding only                   |
| Native mobile                    | Out          | Responsive web covers phones                                 |
| Advertiser self-serve            | Later        | Pitch slide only                                             |

## Personas

| Persona                                    | Wants                                         | Success looks like                                      |
| ------------------------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| Daily Dana, commuter on a phone            | A 1-minute ritual and something to brag about | Plays, shares the dig depth in a group chat             |
| Party Pete, desktop with friends on a call | A free party game with zero setup             | Creates a private room and sends the code in 30 seconds |
| Artsy Ari, likes drawing                   | Recognition and prizes                        | Gets an ad pinned with their handle                     |
| Judge Jo, has 5 minutes                    | Sees the wow fast                             | Plays a daily, sees the dig, joins a public room        |
| Admin Alex, a team member                  | Keeps the board clean                         | Clears the queue in a minute                            |

## Key flows

### F1 Daily dig

Home → Today's prompt → Countdown → Draw 20 s → Result dig → Share or practise or enter bounty.

| Failure                 | Handling                                                           |
| ----------------------- | ------------------------------------------------------------------ |
| CNN model still loading | The countdown waits; the canvas shows a digging progress bar       |
| Model fails to load     | Error state with retry; the daily try stays unused                 |
| Offline at submit       | Keep the drawing locally, retry on reconnect, then show the result |
| Already played today    | Show today's result and a countdown to the next prompt             |
| Unrecognised drawing    | "Lost in the fog", 0 m, share card still works                     |

### F2 Ghost room

Home → Rooms → Public list or code → Room lobby → Host starts → Turns → Results → Rematch.

| Failure            | Handling                                                       |
| ------------------ | -------------------------------------------------------------- |
| Room full or gone  | Toast plus a link back to the list                             |
| Host leaves        | The next player becomes host; toast to everyone                |
| Drawer disconnects | Their fuse burns out normally                                  |
| Nobody else online | Empty state offers creating a room and copying the invite link |

### F3 Ad bounty

Billboard → Campaign → Link account (if guest) → Draw 30 s → Pending → Approved → Voting → Pinned.

| Failure                      | Handling                                                          |
| ---------------------------- | ----------------------------------------------------------------- |
| Moderation flags the drawing | Rejected, with a short reason; no points                          |
| Campaign ends mid-draw       | Submission refused with a clear message; drawing kept as practice |
| Ad reported 3 times          | Auto-hidden pending admin review                                  |

### F4 Vote

Billboard → Vote → Left or right → Next pair, until the pool runs out.

### F5 Link account

Any gated action → "Save your bones" modal → Google or Discord → Back to the action with progress kept.

## Sitemap

| Route             | Screen                                                     | Nav                 |
| ----------------- | ---------------------------------------------------------- | ------------------- |
| /                 | Home hub: today's prompt, streak, rooms, billboard preview | Primary             |
| /daily            | Daily round and result                                     | From home           |
| /rooms            | Public room list, create, join by code                     | Primary             |
| /rooms/[code]     | Room lobby and match                                       | From rooms          |
| /board            | Billboard and live campaigns                               | Primary             |
| /board/[campaign] | Campaign brief, draw ad, vote                              | From board          |
| /crypt            | Profile: points, streak, history, cosmetics, shop          | Primary (user menu) |
| /admin            | Moderation queue, campaign seeding                         | Admin only          |

Primary nav: Today, Rooms, Board, Crypt. The active tab stays highlighted. Settings (sound, theme, Haunted skin) sit in a top-bar menu.

## Cross-cutting UX

- One toast system for joins, errors and unlocks
- Loading: a pixel shovel-dig animation; never a blank screen
- Empty states: an empty graveyard with a call to action
- Errors: plain message plus retry; 404 is "This grave is empty", 500 is "Something rose from the dead"
- Keyboard shortcuts on desktop: B pen, E eraser, Z undo, 1–9 and 0 colours, Enter submit
- Every control is reachable by keyboard and has an accessible name; the canvas offers no text alternative beyond the AI guess

## Baseline decisions

| Row                                              | State                                       |
| ------------------------------------------------ | ------------------------------------------- |
| Accounts (anonymous plus Google or Discord link) | In                                          |
| Email and password login                         | Out                                         |
| Global chat                                      | Out                                         |
| Room chat                                        | In                                          |
| Friends list                                     | Later                                       |
| Push notifications                               | Out                                         |
| Analytics events                                 | In (minimal: play, share, room start, vote) |
| i18n                                             | Out (English only)                          |
| Dark mode                                        | In (Haunted skin doubles as dark)           |

## Data map

| Entity           | Key fields                                       | Retention                                |
| ---------------- | ------------------------------------------------ | ---------------------------------------- |
| Player           | id, handle, character, linked provider           | Until account deletion                   |
| Daily prompt     | date, category, class list                       | Forever                                  |
| Daily submission | player, date, label, confidence, depth, strokes  | Strokes 30 days; label and depth forever |
| Label tally      | date, label, count                               | Forever                                  |
| Room             | code, host, settings, visibility                 | 24 hours after last activity             |
| Match result     | room, players, points                            | 30 days                                  |
| Chat message     | Not stored; realtime broadcast only              | None                                     |
| Campaign         | brand, brief, link, prize, dates, slots          | Forever                                  |
| Ad entry         | campaign, player, strokes, moderation state, Elo | Forever if pinned, else 90 days          |
| Vote             | voter, pair, choice                              | Until the campaign closes plus 30 days   |
| Points ledger    | player, delta, reason                            | Forever                                  |
| Inventory        | player, item                                     | Forever                                  |

## Responsive differences

- Phone: stacked. Info panel on top, canvas and tool dock below within thumb reach. Chat collapses into a drawer.
- Tablet portrait: stacked, larger canvas, chat in a side drawer.
- Tablet landscape and desktop: three columns. Players and info on the left, canvas in the centre, guesses and chat on the right.

## Ship

The hackathon build is done when:

1. A new visitor plays a daily round, sees a dig result and copies a share card, all on a phone.
2. Two browsers join one public room, play a full match with lives, tombstones and chat, and see live strokes and guesses.
3. A linked player submits an ad. It passes moderation and gets voted on, and the billboard shows it pinned with replay and sponsor link.
4. Points accrue from all three pillars, and a player buys one cosmetic.
5. The app is deployed, the repo is public with the Kiro folder, and the demo video is under 3 minutes.
