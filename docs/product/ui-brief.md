# UI Brief

Input for design exploration and for the later DESIGN.md. It defines what the UI must hold; the design pass decides how it looks.

## Feel

Pick up a dusty handheld from a drawer, and it still works and now has an AI in it. The look is retro and tactile, chunky and a little funny. The look must be original: no console shells, system fonts or logos copied from real products.

| Keep                                                             | Avoid                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------- |
| Chunky 1–2 px borders, bevelled buttons, pixel type for headings | Copying a specific console, OS or app UI pixel for pixel |
| Ruled-paper message cards, name tabs on drawings                 | Glassmorphism, soft gradients, generic SaaS cards        |
| Limited palette, dithered fills, crisp pixel icons               | Blur, drop shadows wider than 2 px                       |
| Click and dig sounds, tiny screen shakes                         | Long animations that delay play                          |
| The canvas is the hero on every screen that has one              | Ads that look like real banner ads                       |

## Themes

- Daylight: off-white paper, ink blue chrome, grass-green accents.
- Haunted (seasonal, doubles as dark mode): soil browns, bone white, ghost green and pumpkin accents.

The 16 drawing-palette colours stay fixed across both themes. Only UI chrome must meet WCAG 2.2 AA.

## Signature element

The graveyard cross-section. One vertical strata strip (lawn, topsoil, grave row, catacombs, fossil layer, core) appears on the dig result, the share card and the loading state. The fossil layer hides pixel fossils of dead tech.

## Layout per breakpoint

| Width                                      | Layout                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Under 640 px (phone)                       | Stack: top bar → info panel (prompt, fuse, guesses) → canvas → tool dock. Chat is a bottom drawer. |
| 640–1023 px (tablet portrait)              | Same stack, larger canvas; chat in a right drawer                                                  |
| 1024 px and up (tablet landscape, desktop) | Three columns: left players or info, centre canvas, right guesses and chat                         |

The canvas scales by whole numbers (1×, 2×, 3×) to fit. The tool dock sits next to the hand: below on phones, left of the canvas on desktop.

## Screen inventory

Each screen needs ready, loading, empty and error states where they apply.

| #   | Screen             | Must show                                                                                                                                       |
| --- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Home hub           | Today's prompt teaser, Play button, streak, points, live room count, billboard strip                                                            |
| 2   | Daily round        | 3-2-1 countdown, canvas, tool dock, 20 s timer bar, live top guess                                                                              |
| 3   | Daily result       | Drawing, AI label, share %, dig animation down the strata, depth in metres, "what others drew" chart, share button, practise and bounty buttons |
| 4   | Already played     | Today's result, countdown to next prompt                                                                                                        |
| 5   | Room list          | Public rooms (name, players, category, status), create room, join by code                                                                       |
| 6   | Room lobby         | Code and invite link, player slots with characters, host settings, ready, start                                                                 |
| 7   | Room match         | Big canvas of the current drawer, live guesses, fuse, player ring with lives, tombstone list of used answers, chat                              |
| 8   | Turn result        | "Buried!" or "Fuse out!" moment, points, next player                                                                                            |
| 9   | Match end          | Podium, points earned, rematch                                                                                                                  |
| 10  | Billboard          | Slot grid of pinned ads with brand and artist credit, hover replay, live campaigns strip                                                        |
| 11  | Campaign           | Brief, brand, reward, countdown, draw-ad button, vote button                                                                                    |
| 12  | Draw ad            | 30 s canvas with brief pinned above                                                                                                             |
| 13  | Vote duel          | Two ads side by side (stacked on phone), pick, skip, progress                                                                                   |
| 14  | Crypt (profile)    | Handle, character, points, streak, history, inventory, shop                                                                                     |
| 15  | Shop               | Characters, pens, frames with prices and owned state                                                                                            |
| 16  | Link account modal | Why to link, Google and Discord buttons                                                                                                         |
| 17  | Admin queue        | Pending and reported ads, approve, hide                                                                                                         |
| 18  | 404 and 500        | Themed, with a way home                                                                                                                         |

## Components

Top bar with nav tabs, bevelled button (primary, secondary, danger), tool dock, colour swatch, canvas frame with name tab, guess chips with confidence bars, timer bar or fuse, life pips, player card, chat bubble (ruled-paper card), toast, modal, strata strip, share card, billboard slot, duel card, shop tile.

## Copy voice

Short, playful and graveyard-punny, but never at the cost of clarity. Buttons are verbs ("Dig", "Bury it", "Pass the ghost"). Errors say what happened and what to do next.

## Design deliverables

1. Three distinct directions for the home hub and daily result on phone and desktop.
2. Once the owner picks one, the full screen set above at 375 px and 1280 px.
3. DESIGN.md: identity, tokens (light and Haunted), fonts, icon set, signature element, avoid list, asset licence table.
