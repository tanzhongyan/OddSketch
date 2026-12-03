# OddSketch

[![CI](https://github.com/tanzhongyan/OddSketch/actions/workflows/ci.yml/badge.svg)](https://github.com/tanzhongyan/OddSketch/actions/workflows/ci.yml)
[![CodeQL](https://github.com/tanzhongyan/OddSketch/actions/workflows/codeql.yml/badge.svg)](https://github.com/tanzhongyan/OddSketch/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Doodle it. An AI names your drawing. The rarer the answer, the deeper you dig.

OddSketch is a doodle game for the browser. You draw on a small pixel canvas, an AI that runs on your own device guesses what you drew, and the guess decides what happens next. There is nothing to install, and you can play as a guest.

**Play it:** there is no public deployment yet. Run the game locally with the steps in [DEVELOPMENT.md](DEVELOPMENT.md).

## How to play

1. Open the home page and pick a mode.
2. Draw with the pen on the 320x240 canvas. Pick one of 16 colours, switch between a thin and a thick pen, erase, undo or clear.
3. While you draw, the AI shows its current top guess. Press the submit button (`Bury it` or `Pass it`) to hand in that guess. You never pick from a list.
4. A guess that fits the round's theme counts. Anything else fails the round.
5. Play points go to your balance. Spend them on cosmetics and power-ups in the shop. Points are never sold.

Guests can play the Daily Dig and join rooms. Link a Google or Discord account to keep your points, spend them in the shop, vote on Doodle Requests and win cosmetics.

## The three modes

### Daily Dig

A solo run of 7 rounds, 30 seconds each. Everyone gets the same 7 themes on the same UTC day, for example "Down on the farm". Each theme has a fixed rarity for every answer: a common answer digs a few metres, a rare one digs deep, and the rarest digs 70 m. Your 7 drawings are stacked into one shaft, which you can read against nine layers from Sunny Lawn down to Candy Core at 400 m. At the end you get a share card to copy. One ranked run counts per day, and practice runs are unranked. Your streak counts every UTC day with a ranked round.

### Ghost Rooms

A multiplayer party game for up to 8 players. A ghost passes between the living players in turn. When it reaches you, draw something in the current category and pass it on before your fuse burns out. A fuse that burns out costs a heart. Each answer can be used once per match, and rarer answers earn more points. The last player with hearts wins. Hosts choose public or private rooms, hearts, fuse length, categories and chat. Rooms run live over WebSockets.

### Doodle Requests and the billboard

The Draw tab holds Doodle Requests. A Request is a short description, sometimes with a reference picture, posted by the team or a partner. Linked players draw a 30-second answer. When submissions close, players vote in one-on-one duels, picking the left or right drawing or skipping. The top drawings are pinned to the billboard, where hovering or long-pressing replays the drawing. Every approved drawing earns entry points, and the top places win cosmetics.

## Shop and profile

Spend points in the shop on pen trails, tools for the dig, characters and profile frames, plus power-ups such as Peek, which shows real doodles of the rarest answer in the current theme. A day that used a power-up carries a "Dug with help" mark. The profile shows what you own, what you have equipped, your history and your power-up stock. Supporters can sponsor the game on the sponsor page for an exclusive cosmetic and bonus points.

## Screenshots

Every screen has Storybook stories, so you can see them without a database. Run `bun run storybook` and open:

- **Daily Dig result:** `Daily dig/DailySummary`, the shaft with seven drawings at their depths.
- **Ghost Rooms match:** `Ghost rooms/MatchScreen`, a player drawing while the fuse burns.
- **Billboard:** `Doodle Requests/BillboardGrid`, pinned drawings from a Doodle Request.

## Built with

| Layer    | Choice                                                         |
| -------- | -------------------------------------------------------------- |
| App      | Next.js 16 (App Router), React 19, TypeScript, tRPC 11, Bun    |
| Data     | Supabase Auth and Postgres through Drizzle ORM                 |
| Rooms    | Cloudflare Workers with one Durable Object per room            |
| Drawing  | Canvas 2D on a 320x240 pixel buffer, replayable stroke records |
| AI guess | Pretrained QuickDraw classifier running in the browser         |
| UI       | Tailwind CSS 4, shadcn/ui, Storybook                           |
| Hosting  | Vercel (app), hosted Supabase, Cloudflare (rooms)              |

## Learn more

- [DEVELOPMENT.md](DEVELOPMENT.md): run the game locally, commands, environment variables, database workflow.
- [CONTRIBUTING.md](.github/CONTRIBUTING.md) and the [code of conduct](.github/CODE_OF_CONDUCT.md): how to propose and land a change.
- [ARCHITECTURE.md](ARCHITECTURE.md) and [runbook](docs/runbook.md): code map and operations.
- [docs/](docs/README.md): product docs, design notes and decisions.
- [SECURITY.md](.github/SECURITY.md) and [LICENSE](LICENSE).
