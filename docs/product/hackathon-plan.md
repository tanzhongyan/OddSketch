# Hackathon Plan

## Category pitch: Resurrection

Handheld doodle chat and 90s paint software died with their hardware. OddSketch brings them back to the web with three things they never had. An AI in your browser reads your doodle. A worldwide daily run of seven themes rewards the rarest answers. Brands pay for Doodle Requests that players answer with their own drawings.

## Submission checklist

| Item                                                                                     | Owner       | Done                |
| ---------------------------------------------------------------------------------------- | ----------- | ------------------- |
| Public GitHub repo with all source, assets and setup steps                               | All         |                     |
| MIT licence visible in the repo About panel                                              | Lead        | Licence file exists |
| The Kiro folder (specs, hooks, steering) at the repo root, not gitignored                | All         |                     |
| Deployed app URL; guest play needs no credentials                                        | Lead        |                     |
| Text description of features                                                             | Lead        |                     |
| Demo video under 3 minutes on YouTube, public, no copyrighted music or third-party marks | Video owner |                     |
| Kiro usage write-up                                                                      | All         |                     |
| Best Student: LinkedIn, student email, year, degree, school for each member              | Each member |                     |
| Social Blitz: post starting with #KiroweenHackathon26, URL in submission                 | Any member  |                     |
| Bonus Blog: public post mentioning Kiroween 2026, URL in submission                      | Any member  |                     |

## Kiro usage plan

Judges score how well we used Kiro, so every pillar runs through it and leaves evidence in the repo.

| Kiro feature         | How we use it                                                                                                                                                                   | Evidence for the write-up                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Steering             | Turn these product docs into product, tech and structure steering files; point Kiro at the repo's AGENTS.md rules                                                               | Before and after of a Kiro answer with and without steering |
| Specs                | One spec per pillar (daily dig, ghost rooms, Doodle Requests) plus a shared canvas-engine spec, each with requirements, design and tasks                                        | Spec files, and how tasks mapped to commits                 |
| Hooks                | On save: lint and typecheck the file. On spec task done: run affected tests. On schema change: generate the migration.                                                          | Hook files and time saved                                   |
| Property-based tests | Tier-to-depth and layer lookup, stroke recording round-trip, points ledger never negative, OpenSkill ranking lists only entries with enough duels, no repeat answers in a match | Bugs PBT caught that unit tests missed                      |
| MCP                  | Supabase MCP for schema and data checks; a browser MCP for responsive screenshots                                                                                               | Workflows MCP made possible                                 |
| Powers               | Evaluate the available powers for Supabase, testing and frontend best practices                                                                                                 | Which powers we kept and why                                |
| IDE vs CLI vs Crew   | IDE for spec work, CLI for hooks and batch runs; trial Crew for parallel pillar work                                                                                            | Comparison notes                                            |

Keep a running log of Kiro moments (prompts, saves, surprises) from day 1. The write-up and blog draw on it.

## Nine-day schedule

| Day | Daily owner                                                          | Rooms owner                      | Requests owner                            |
| --- | -------------------------------------------------------------------- | -------------------------------- | ----------------------------------------- |
| 1   | Spike S1 CNN fit; Kiro steering                                      | Spike S2 realtime load           | Spike S3 auth link; pick design direction |
| 2   | Canvas engine and recorder (shared)                                  | Room list, lobby, presence       | Auth, player, points ledger schema        |
| 3   | CNN worker, live guesses                                             | Turn loop, fuse, lives           | Request, drawing entry, moderation        |
| 4   | Daily round submit, fixed tiers                                      | Stroke broadcast, spectating     | Vote duels, OpenSkill                     |
| 5   | **Checkpoint:** each pillar works end to end, or its P1 rows are cut |                                  |                                           |
| 6   | Dig animation, strata, summary, share card                           | Tombstones, chat, host migration | Billboard, replay, pinning                |
| 7   | Integration, Dark theme, SFX                                         | Match end, results write         | Profile, shop, cosmetics, admin queue     |
| 8   | Deploy, seed prompts and campaigns, bug bash on phones               |                                  |                                           |
| 9   | Record video, write-up, blog, social post, submit                    |                                  |                                           |

## Demo video script (under 3 minutes)

| Time      | Shot                                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:15 | Hook: a crayon notebook page boots; "Doodle chat died. We dug it up."                                                                        |
| 0:15–0:55 | Daily dig on a phone: two rounds of 30 s draw with live guesses, a block-by-block dig, the end-of-day summary down to the core, share card   |
| 0:55–1:45 | Ghost room on desktop with two other players: hot-potato turns, live strokes, a pumpkin balloon fuse inflating and popping, tombstones, chat |
| 1:45–2:25 | Billboard: answer a Request from a fictional requester, vote a duel, see it pinned, hover replay                                             |
| 2:25–2:55 | How Kiro built it: specs, hooks, PBT catch, steering                                                                                         |
| 2:55–3:00 | URL and call to action                                                                                                                       |
