# Experience

## Surfaces

| Surface                          | State        | Notes                                                        |
| -------------------------------- | ------------ | ------------------------------------------------------------ |
| Web app (phone, tablet, desktop) | In           | The only player surface                                      |
| Landing page                     | Out          | The home screen is the landing; judges play within one click |
| Admin                            | In (minimal) | Moderation queue and Request creation only                   |
| Native mobile                    | Out          | Responsive web covers phones                                 |
| Advertiser self-serve            | Later        | Pitch slide only                                             |

## Personas

| Persona                                    | Wants                                         | Success looks like                                      |
| ------------------------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| Daily Dana, commuter on a phone            | A 5-minute ritual and something to brag about | Plays, shares the dig depth in a group chat             |
| Party Pete, desktop with friends on a call | A free party game with zero setup             | Creates a private room and sends the code in 30 seconds |
| Artsy Ari, likes drawing                   | Recognition and rewards                       | Gets a drawing pinned with their handle                 |
| Judge Jo, has 5 minutes                    | Sees the wow fast                             | Plays a daily, sees the dig, joins a public room        |
| Admin Alex, a team member                  | Keeps the board clean                         | Clears the queue in a minute                            |

## Key flows

### F1 Daily dig

Daily tab → Today's run → for each of 7 rounds: theme → countdown → draw up to 30 s, with an optional power-up (the timer pauses during its dialog and restarts at 30 s after the purchase) → submit "Bury it" (or time out) → dig or fail beat → what others drew → End-of-day summary after round 7 → Share, practise or go to Draw. There is no separate Results screen.

| Failure                 | Handling                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| CNN model still loading | The countdown waits; the canvas shows a digging progress bar                                  |
| Model fails to load     | Error state with retry; the daily try stays unused                                            |
| Offline at submit       | Keep the drawing locally, retry on reconnect, then show the result                            |
| Already played today    | Show today's end-of-day summary and a countdown to the next day                               |
| Fail round              | Screen shake, a scribble over the hole, "Nothing dug up", 0 m for that round; the run goes on |
| Leaves mid-run          | Rounds already submitted stay; the run resumes at the next round the same UTC day             |

### F2 Ghost room

Multiplayer tab → Public list or code → Room lobby → Host starts → Turns → Results → Rematch.

| Failure            | Handling                                                       |
| ------------------ | -------------------------------------------------------------- |
| Room full or gone  | Toast plus a link back to the list                             |
| Host leaves        | The next player becomes host; toast to everyone                |
| Drawer disconnects | Their fuse burns out normally                                  |
| Nobody else online | Empty state offers creating a room and copying the invite link |

### F3 Doodle Request

Draw tab → Billboard → Request (description and optional reference picture) → Link account (if guest) → Draw 30 s → Pending → Approved → Voting → Pinned.

| Failure                      | Handling                                                          |
| ---------------------------- | ----------------------------------------------------------------- |
| Moderation flags the drawing | Rejected, with a short reason; no points                          |
| Campaign ends mid-draw       | Submission refused with a clear message; drawing kept as practice |
| Drawing reported 3 times     | Auto-hidden pending admin review                                  |

### F4 Vote

Draw tab → Billboard → Vote → Left or right → Next pair, until the pool runs out.

### F5 Link account

Any gated action → "Save your bones" modal → Google or Discord → Back to the action with progress kept.

## Sitemap

| Route             | Screen                                                                                  | Tab                 |
| ----------------- | --------------------------------------------------------------------------------------- | ------------------- |
| /                 | Home hub: today's run, streak, live public rooms as houses on a hill, billboard preview | Daily (entry point) |
| /daily            | Daily run: rounds, dig, end-of-day summary                                              | Daily               |
| /rooms            | Public room list, create, join by code                                                  | Multiplayer         |
| /rooms/[code]     | Room lobby and match                                                                    | Multiplayer         |
| /board            | Billboard and live Requests (Doodle Requests)                                           | Draw                |
| /board/[campaign] | Request description and picture, draw, vote                                             | Draw                |
| /shop             | Shop: cosmetics and power-ups (behind the `cosmetics_shop` flag)                        | Shop                |
| /profile          | Profile: points, streak, history, cosmetics                                             | Profile             |
| /admin            | Moderation queue, Request creation                                                      | Admin only, no tab  |

Navigation tabs: Daily, Draw, Multiplayer, Shop, Profile. The active tab stays highlighted. The Draw tab is Doodle Requests: draw what a Request asks for, vote and see the billboard. Settings (sound, theme with Light, Dark and Auto) sit in a top-bar menu.

## Cross-cutting UX

- One toast system for joins, errors and unlocks
- Loading: a crayon dig animation; never a blank screen
- Empty states: an empty page of lined paper with a call to action
- Errors: plain message plus retry; 404 is "Nothing dug up here", 500 is "The shovel broke"
- Keyboard shortcuts on desktop: B pen, E eraser, Z undo, 1–9 and 0 colours, Enter submit
- Every control is reachable by keyboard and has an accessible name; the canvas offers no text alternative beyond the AI guess

## Baseline decisions

| Row                                              | State                                          |
| ------------------------------------------------ | ---------------------------------------------- |
| Accounts (anonymous plus Google or Discord link) | In                                             |
| Email and password login                         | Out                                            |
| Global chat                                      | Out                                            |
| Room chat                                        | In                                             |
| Friends list                                     | Later                                          |
| Push notifications                               | Out                                            |
| Analytics events                                 | In (minimal: play, share, room start, vote)    |
| i18n                                             | Out (English only)                             |
| Themes                                           | In (Light, Dark and Auto; Auto is the default) |

## Data map

| Entity                             | Key fields                                                                  | Retention                                |
| ---------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------- |
| Player                             | id, handle, character, linked provider                                      | Until account deletion                   |
| Daily prompt                       | date, 7 theme ids with their fixed class lists                              | Forever                                  |
| Daily round                        | player, date, round, label, confidence, depth, strokes                      | Strokes 30 days; label and depth forever |
| Room                               | code, host, settings, visibility                                            | 24 hours after last activity             |
| Match result                       | room, players, points                                                       | 30 days                                  |
| Chat message                       | Not stored; realtime broadcast only                                         | None                                     |
| Campaign (a Request)               | description, reference picture, requester name, link, reward, dates, slots  | Forever                                  |
| Ad entry (a drawing for a Request) | campaign, player, strokes, moderation state, OpenSkill mu and σ, duel count | Forever if pinned, else 90 days          |
| Vote                               | voter, pair, choice                                                         | Until the campaign closes plus 30 days   |
| Points ledger                      | player, delta, reason                                                       | Forever                                  |
| Inventory                          | player, item                                                                | Forever                                  |

## Responsive differences

- Phone: stacked. Info panel on top, canvas and tool dock below within thumb reach. Chat collapses into a drawer.
- Tablet portrait: stacked, larger canvas, chat in a side drawer.
- Tablet landscape and desktop: three columns. Players and info on the left, canvas in the centre, guesses and chat on the right.

## Ship

The hackathon build is done when:

1. A new visitor plays a daily run of 7 rounds, sees the end-of-day summary and copies a share card, all on a phone.
2. Two browsers join one public room, play a full match with lives, tombstones and chat, and see live strokes and guesses.
3. A linked player draws a Request from its description and picture. The drawing passes moderation and gets voted on, and the billboard shows it pinned with replay and the requester name.
4. Points accrue from all three pillars, and a player buys one cosmetic.
5. The app is deployed, the repo is public with the Kiro folder, and the demo video is under 3 minutes.
