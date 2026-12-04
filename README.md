# OddSketch

[![CI](https://github.com/tanzhongyan/OddSketch/actions/workflows/ci.yml/badge.svg)](https://github.com/tanzhongyan/OddSketch/actions/workflows/ci.yml)
[![CodeQL](https://github.com/tanzhongyan/OddSketch/actions/workflows/codeql.yml/badge.svg)](https://github.com/tanzhongyan/OddSketch/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Doodle it. An AI names your drawing. The rarer the answer, the deeper you dig.

OddSketch is a doodle game for the browser. You draw on a small pixel canvas, an AI that runs on your own device guesses what you drew, and the guess decides what happens next. There is nothing to install, and you can play as a guest.

**Play it:** there is no public deployment yet. You can run the game locally with the steps in [DEVELOPMENT.md](DEVELOPMENT.md).

## How to play

1. Open the home page and pick a mode.
2. Draw with the pen on the 320x240 canvas. Pick one of 16 colours, switch between a thin and a thick pen, erase, undo or clear.
3. While you draw, the AI shows its current top guess. Press the submit button (`Bury it` or `Pass it`) to hand in that guess. You never pick from a list.
4. A guess that fits the round's theme counts. Anything else fails the round.
5. Play points go to your balance. Spend them on cosmetics and power-ups in the shop. Points are never sold.

Guests can play the Daily Dig and join rooms. Link a Google account to keep your points, spend them in the shop, vote on Doodle Requests and win cosmetics.

## The three modes

### Daily Dig

A solo run of 7 rounds, 30 seconds each. Everyone gets the same 7 themes on the same UTC day, for example "Down on the farm". Each theme has a fixed rarity for every answer: a common answer digs a few metres, a rare one digs deep, and the rarest digs 70 m. Your 7 drawings are stacked into one shaft, which you can read against nine layers from Sunny Lawn down to Candy Core at 400 m. At the end you get a share card to copy. One ranked run counts per day, and practice runs are unranked. Your streak counts every UTC day with a ranked round.

### Ghost Rooms

A multiplayer party game for up to 8 players. A ghost passes between the living players in turn. When it reaches you, draw something in the current category and pass it on before your fuse burns out. A fuse that burns out costs a heart. Each answer can be used once per match, and rarer answers earn more points. The last player with hearts wins. Hosts choose public or private rooms, hearts, fuse length, categories and chat. Rooms run live over WebSockets.

### Doodle Requests and the billboard

The Draw tab holds Doodle Requests. A Request is a short description, sometimes with a reference picture, posted by the team or a partner. Linked players draw a 30-second answer. When submissions close, players vote in one-on-one duels, picking the left or right drawing or skipping. The top drawings are pinned to the billboard, where hovering or long-pressing replays the drawing. Every approved drawing earns entry points, and the top places win cosmetics.

## Shop and profile

Spend points in the shop on pen trails, tools for the dig, characters and profile frames, plus power-ups such as Peek, which shows real doodles of the rarest answer in the current theme. A day that used a power-up carries a "Dug with help" mark. The profile shows what you own, what you have equipped, your history and your power-up stock. Supporters can sponsor the game on the sponsor page for an exclusive cosmetic and bonus points.

## Built for Kiroween

OddSketch is our entry in the Kiroween 2026 Resurrection category.

Handheld doodle chat and 90s paint software died with their hardware. OddSketch brings them back to the web with three things they never had. An AI in your browser reads your doodle. A worldwide daily run of seven themes rewards the rarest answers. Brands pay for Doodle Requests that players answer with their own drawings.

| Kiro feature         | How we use it                                                                                                                                                                   | Evidence for the write-up                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Steering             | Turn these product docs into product, tech and structure steering files; point Kiro at the repo's AGENTS.md rules                                                               | Before and after of a Kiro answer with and without steering |
| Specs                | One spec per pillar (daily dig, ghost rooms, Doodle Requests) plus a shared canvas-engine spec, each with requirements, design and tasks                                        | Spec files, and how tasks mapped to commits                 |
| Hooks                | On save: lint and typecheck the file. On spec task done: run affected tests. On schema change: generate the migration.                                                          | Hook files and time saved                                   |
| Property-based tests | Tier-to-depth and layer lookup, stroke recording round-trip, points ledger never negative, OpenSkill ranking lists only entries with enough duels, no repeat answers in a match | Bugs PBT caught that unit tests missed                      |
| MCP                  | Supabase MCP for schema and data checks; a browser MCP for responsive screenshots                                                                                               | Workflows MCP made possible                                 |
| Powers               | Evaluate the available powers for Supabase, testing and frontend best practices                                                                                                 | Which powers we kept and why                                |
| IDE vs CLI vs Crew   | IDE for spec work, CLI for hooks and batch runs; trial Crew for parallel pillar work                                                                                            | Comparison notes                                            |

## For developers

- [DEVELOPMENT.md](DEVELOPMENT.md): run the game locally, commands, environment variables, database workflow, Storybook.
- [ARCHITECTURE.md](ARCHITECTURE.md): code map, request flow, stack and decisions.
- [OPERATIONS.md](OPERATIONS.md): deploy, environments, integrations and the runbook.
- [GAME_DESIGN.md](GAME_DESIGN.md) and [DESIGN.md](DESIGN.md): rules, economy, brand and motion.
- [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
- [LICENSE](LICENSE).
