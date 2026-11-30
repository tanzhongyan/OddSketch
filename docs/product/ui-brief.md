# UI Brief

Input for the design document `docs/design/DESIGN.md`. It defines what the UI must hold; the chosen direction decides how it looks.

## Direction

Crayon World (`docs/design/prototypes/dir-2.html`, decision S47): a kid's crayon on lined notebook paper, wobbly outlines and pixel-crayon doodles. Cosmetic art follows `docs/design/cosmetics.md`. Motion, strata and sound words follow `docs/design/motion-and-strata.md`. Those two documents are the sources; this brief links them and does not copy them.

## Feel

A kid drew the game in crayon on lined paper, and an AI quietly judges it. The look is wobbly, tactile and a little funny, with chunky pixel doodles. It must be original: no console shells, system fonts or logos copied from real products.

| Keep                                                           | Avoid                                                    |
| -------------------------------------------------------------- | -------------------------------------------------------- |
| Wobbly crayon outlines, wax-colour fills, stepped 8 fps jitter | Copying a specific console, OS or app UI pixel for pixel |
| Ruled-paper message cards, name tabs on drawings               | Glassmorphism, soft gradients, generic SaaS cards        |
| Limited palette, chunky pixels, crisp pixel icons              | Blur, drop shadows wider than 2 px                       |
| Crayon dig sounds, tiny screen shakes                          | Long animations that delay play                          |
| The canvas is the hero on every screen that has one            | Ads that look like real banner ads                       |

## Themes

- Light: cream notebook paper with blue lines, full-saturation crayon colours.
- Dark: a crayon Halloween night with navy-black paper, pumpkin orange and Kiro purple `#9046FF`. Decorations glow.
- Auto: follows the system and is the default. A switch while an animation runs applies at the next beat.

The 16 drawing-palette colours stay fixed across all themes. Only UI chrome must meet WCAG 2.2 AA.

## Signature element

The dig shaft. One vertical strip of nine crayon layers (Sunny Lawn, Wormy Soil, Root Tangle, Junk Drawer, Clay Cellar, Bone Attic, Gem Pocket, Gold Vein, Candy Core) appears in the dig animation, the end-of-day summary, the share card and the loading state. Each deeper layer has more colours, decorations and animated parts.

## Layout per breakpoint

| Width                                      | Layout                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Under 640 px (phone)                       | Stack: top bar → info panel (prompt, fuse, guesses) → canvas → tool dock. Chat is a bottom drawer. |
| 640–1023 px (tablet portrait)              | Same stack, larger canvas; chat in a right drawer                                                  |
| 1024 px and up (tablet landscape, desktop) | Three columns: left players or info, centre canvas, right guesses and chat                         |

The canvas scales by whole numbers (1×, 2×, 3×) to fit. The tool dock sits next to the hand: below on phones, left of the canvas on desktop.

## Screen inventory

Each screen needs ready, loading, empty and error states where they apply.

| #   | Screen             | Must show                                                                                                                                                                                                                                                                                              |
| --- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Home hub           | Three mode zones (decision S56): Daily Dig with today's rounds and depth, Ghost Rooms with live rooms, Ad Bounties with the live bounty and billboard                                                                                                                                                  |
| 2   | Daily round        | Theme name and round number (1 to 7), 3-2-1 countdown, canvas, tool dock, 20 s timer bar, live top guess, always-visible `Bury it: <top guess>` button (disabled on an empty canvas, "Keep drawing" below `CONFIRM_CONFIDENCE_MIN`)                                                                    |
| 3   | Dig and fail beat  | After the submit or the timer: the block-by-block dig with the equipped tool, tier badge and metres; the fail beat for a 0 m round                                                                                                                                                                     |
| 4   | What others drew   | After each round: the share of players per label for that theme, as social info                                                                                                                                                                                                                        |
| 4b  | End-of-day summary | After round 7: the shaft with the 7 drawings at depth, total metres, layer reached, share card, practise and Draw buttons. Also shown when the player has already played today, with a countdown to the next day                                                                                       |
| 5   | Room list          | Public rooms (name, players, category, status), create room, join by code                                                                                                                                                                                                                              |
| 6   | Room lobby         | Code and invite link, player slots with characters, host settings, ready, start                                                                                                                                                                                                                        |
| 7   | Room match         | Big canvas of the current drawer, live guess and "Bury it" button for the holder (a rejected submit shakes the button and the fuse keeps burning), the pumpkin balloon fuse (inflation only; a seconds number only under reduced motion), player ring with lives, tombstone list of used answers, chat |
| 8   | Turn result        | Pass or pop moment, points, next player                                                                                                                                                                                                                                                                |
| 9   | Match end          | Podium, points earned, rematch                                                                                                                                                                                                                                                                         |
| 10  | Billboard          | Slot grid of pinned ads with brand and artist credit, hover replay, live campaigns strip                                                                                                                                                                                                               |
| 11  | Campaign           | Brief, brand, reward, countdown, draw-ad button, vote button                                                                                                                                                                                                                                           |
| 12  | Draw ad            | 30 s canvas with brief pinned above                                                                                                                                                                                                                                                                    |
| 13  | Vote duel          | Two ads side by side (stacked on phone), pick, skip, progress                                                                                                                                                                                                                                          |
| 14  | Profile            | Handle, character, points, streak, history, inventory, equipped tool, character, pen and frame                                                                                                                                                                                                         |
| 15  | Shop               | Tools, characters, pens and frames with prices and owned state                                                                                                                                                                                                                                         |
| 16  | Link account modal | Why to link, Google and Discord buttons                                                                                                                                                                                                                                                                |
| 17  | Admin queue        | Pending and reported ads, approve, hide                                                                                                                                                                                                                                                                |
| 18  | 404 and 500        | Themed, with a way home                                                                                                                                                                                                                                                                                |

## Components

Top bar with nav tabs, bevelled button (primary, secondary, danger), tool dock, colour swatch, canvas frame with name tab, guess chips with confidence bars, timer bar, pumpkin balloon fuse, life pips, player card, chat bubble (ruled-paper card), toast, modal, dig shaft, tier badge, share card, billboard slot, duel card, shop tile.

## Copy voice

Short, playful and kid-logic, but never at the cost of clarity. Buttons are verbs ("Dig", "Bury it", "Pass the ghost"). Errors say what happened and what to do next.

## Design deliverables

1. The three directions were compared and Crayon World was chosen (S47).
2. The full screen set above at 375 px and 1280 px, in Light and Dark.
3. DESIGN.md: identity, tokens (Light and Dark), fonts, icon set, signature element, avoid list, asset licence table.
