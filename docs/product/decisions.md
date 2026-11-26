# Decisions Log

Output of the grill session on 2026-11-26. Settled items are owner calls. Assumptions are recommended defaults the owner has not yet confirmed. Open questions block a spec.

## Settled

| #   | Decision                                                                                                                            | Notes                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| S1  | Category: **Resurrection**                                                                                                          | Revives handheld doodle chat and 90s paint software with an in-browser AI     |
| S2  | All three pillars are P0: daily game, multiplayer rooms, ad bounties                                                                | Owner accepted the scope risk; see the day-5 checkpoint in the hackathon plan |
| S3  | Seasonal "Haunted" skin, timeless core                                                                                              | Spooky shows through theme, prompts, ghost cursor and SFX, not every surface  |
| S4  | Bonus prizes: Best Student, Social Blitz, Bonus Blog                                                                                | Best Demo applies automatically                                               |
| S5  | Daily round: 20 seconds, one ranked try per player per day                                                                          | Unlimited unranked practice afterwards                                        |
| S6  | Unrecognised or off-category drawing scores 0, no retry                                                                             | The fail is shareable and part of the comedy                                  |
| S7  | Recognition: client-side QuickDraw CNN only, no vision LLM                                                                          | Affordability first; model choice pending a spike                             |
| S8  | No server validation of CNN results; the server stores the client-reported label and confidence unchecked, so rarity is best-effort | Nothing valuable rides on daily or room scores                                |
| S9  | Fully responsive: phone, tablet, desktop                                                                                            | Players draw directly on the canvas; no separate display screen               |
| S10 | Rarity theme: **Graveyard Dig**                                                                                                     | Rarer answers get buried deeper                                               |
| S11 | Room mode: Puffer-Party-style survival with lives and host settings                                                                 | Plus room chat                                                                |
| S12 | Hot-potato turns                                                                                                                    | One player draws while everyone watches strokes and live AI guesses           |
| S13 | No repeat answers within a match                                                                                                    | Used answers become tombstones                                                |
| S14 | Public room list plus private 4-letter codes                                                                                        | Max 8 players; guests may join                                                |
| S15 | Stack: keep the repo template, add Supabase for auth, Postgres and realtime                                                         | Deploy on Vercel                                                              |
| S16 | Login exists to track progress, submit ads, vote and keep stats                                                                     | Anonymous play first, upgrade later                                           |
| S17 | Points economy: earn points and spend them on cosmetics (characters, pens); real prizes come only from sponsor campaigns            | See A6 for the guardrail                                                      |
| S18 | Billboard and ad bounties use seeded fictional brands                                                                               | Keeps third-party trademarks out of the demo video                            |
| S19 | Team: three builders, nine days                                                                                                     | Deadline date to confirm (Q1)                                                 |

## Assumptions (recommended defaults)

| #   | Assumption                                                                                                         | Why                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| A1  | Daily prompt resets at 00:00 UTC for everyone                                                                      | One shared puzzle makes rarity meaningful                                                 |
| A2  | Every prompt is a category that maps to a curated set of QuickDraw classes                                         | The CNN knows only 345 classes                                                            |
| A3  | Guests play daily and rooms as Supabase anonymous users; linking Google or Discord keeps their progress            | Zero-friction first play                                                                  |
| A4  | Ad submission, voting, spending points and prize claims require a linked account                                   | Limits ballot stuffing and prize fraud                                                    |
| A5  | Moderation: OpenAI omni-moderation (free) on ad drawings, report auto-hides after 3 reports, admin hide            | $0; catches sexual and violent images, not drawn text                                     |
| A6  | Real-life prizes come only from winning sponsor campaigns, never from spending points                              | Points come from an unvalidated client CNN; tying cash-value prizes to them invites fraud |
| A7  | Ad ranking uses pairwise votes scored with Elo                                                                     | Few votes still give a stable order                                                       |
| A8  | Room host's browser runs the turn timer and order; a new host is chosen if the host leaves                         | No game server to build                                                                   |
| A9  | Room chat: text only, rate-limited, basic profanity filter                                                         | Cheap safety for an open lobby                                                            |
| A10 | Canvas: 320×240 logical pixels, 16-colour palette, aliased strokes                                                 | Retro look and a fixed CNN input                                                          |
| A11 | SFX on by default with a visible mute; respect reduced motion                                                      | Delight without annoying people                                                           |
| A12 | Auto-generated spooky handle (for example "Moody Teapot 4821"), editable once linked                               | Identity without forms                                                                    |
| A13 | Product UI avoids Nintendo, Microsoft and Krillion names and look-alikes; inspirations appear only in the write-up | Trademark rule in the submission terms                                                    |

## Open questions

| #   | Question                                                                                  | Blocks                                    |
| --- | ----------------------------------------------------------------------------------------- | ----------------------------------------- |
| Q1  | What is the exact submission deadline (date and timezone)?                                | Schedule                                  |
| Q2  | Which real prizes, if any, back the seeded campaigns, and who ships them?                 | Prize claim flow copy                     |
| Q3  | Who on the team owns which pillar?                                                        | Ticket assignment                         |
| Q4  | Which CNN model ships: DoodleNet, another pretrained model, or our own small model?       | Daily and room specs; answered by spike 1 |
| Q5  | Does a room match end at last ghost standing, at max points, or at whichever comes first? | Room spec                                 |
