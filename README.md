# OddSketch

Doodle it. An AI names your drawing. The rarer the answer, the deeper you dig.

![The OddSketch home page: a crayon hill with signs for Daily Dig, Ghost Rooms and Doodle Requests, a ghost with a spade, and billboards.](public/readme/home.webp)

OddSketch is a doodle game you play in your browser. You draw on a small pixel canvas, and a tiny AI on your own device guesses what it is.

**Play now at [oddsketch.io](https://oddsketch.io).** There is nothing to install, and you can play as a guest.

## How to play

![Drawing in a Daily Dig round: a circle on the canvas, the Ghost's live guess "circle 88%", and the Bury it button that hands the guess in.](public/readme/daily-dig.webp)

1. Pick a mode on the home page.
2. Draw with the pen. Pick a colour, switch pen size, erase, undo or clear.
3. While you draw, the Ghost shows its best guess.
4. Press the big button to hand in that guess. You never pick from a list.
5. A guess that fits the theme counts. Rarer answers score more.

## Daily Dig

![A Daily Dig round: the shaft on the left, a circle on the canvas, the Ghost guessing "circle", and today's seven themes on the right.](public/readme/daily-dig.webp)

A solo run of seven rounds, with 30 seconds to draw each one. Everyone in the world gets the same seven themes that day.

Each answer that fits the theme digs your shaft deeper. A common answer digs a few metres, and the rarest digs 70 m. Your drawings stack into one shaft through layers of crayon earth.

You get one ranked run a day, and the day resets at 00:00 UTC. Practice runs are for fun and are not ranked. At the end, copy a share card for your group chat.

![The Daily Dig on a phone: the round timer, a house drawn on the canvas, the Ghost guessing house, and the Bury it button.](public/readme/daily-dig-mobile.webp)

## Ghost Rooms

![A Ghost Rooms match: two players with hearts, a pumpkin with a burning fuse, a house on the canvas, and the Pass it button.](public/readme/ghost-room.webp)

A live party game for 2 to 8 players. Share the four-letter room code to invite friends.

A ghost passes from player to player. When it reaches you, draw something in the category before the fuse burns out. Then pass it on.

A burnt fuse costs a heart. Each answer works only once per match. The last player with hearts wins.

## Doodle Requests and the Board

![The Board: three open Doodle Requests, a ghost in a cocoa cup and a running loaf of bread as reference pictures, each with its requester, prizes and time left.](public/readme/board.webp)

The Draw tab holds Doodle Requests. A Request asks everyone to draw one thing in 30 seconds. Some come with a reference picture.

When drawing closes, players vote between two drawings at a time and earn points for voting. The favourite drawings get pinned to the Board. Tap one to watch it being drawn again.

![A vote duel: the haunted loaf Request on the left and two players' loaf drawings side by side, each with a This one button.](public/readme/board-vote.webp)

## Free to play

![The Shop: a preview of your ghost and spade, filters for tools, characters, pens, frames and power-ups, and pen trails with their prices.](public/readme/shop.webp)

Every mode is free, as a guest or signed in with Google. Sign in to keep your points, vote on Requests and spend points in the Shop.

- **Points:** you earn them only by playing. Points are never sold.
- **Shop:** spend points on pen trails, dig tools, characters, frames and power-ups. Looks never change your score.
- **Power-ups:** Peek shows real doodles of the rarest answer in a theme. A day that used one carries a "Dug with help" mark.
- **Sponsoring:** an optional one-off payment of USD 2, 4 or 10. You get an exclusive cosmetic and bonus points. Nothing renews.

## Built with Kiro

OddSketch is our entry for Kiroween 2026, in the Resurrection category. A team of three built it in nine days.

Handheld doodle chat and 90s paint programs died with their hardware. OddSketch brings them back to the web with an AI judge and a daily worldwide dig.

We built it with Kiro:

- **Specs:** each feature started as a Kiro spec with requirements, a design and tasks. Read them in [`.kiro/specs/`](.kiro/specs/).
- **Steering:** short product, tech and structure notes in [`.kiro/steering/`](.kiro/steering/) keep Kiro on our rules.
- **Hooks:** [`.kiro/hooks/`](.kiro/hooks/) run the tests after each task and guard secret files from edits.

## For developers

- [DEVELOPMENT.md](DEVELOPMENT.md): run the game on your machine.
- [ARCHITECTURE.md](ARCHITECTURE.md): how the code fits together.
- [OPERATIONS.md](OPERATIONS.md): deploys, services and the runbook.
- [GAME_DESIGN.md](GAME_DESIGN.md): rules, modes and the points economy.
- [DESIGN.md](DESIGN.md): brand, colours and motion.
- [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
- [LICENSE](LICENSE): MIT.
