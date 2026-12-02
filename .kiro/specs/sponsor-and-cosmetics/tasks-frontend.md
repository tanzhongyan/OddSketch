# Implementation Plan: sponsor-and-cosmetics (frontend)

**Goal:** Build the `/sponsor` page and the art for the new catalogue items.

**Architecture:** A server component reads the `sponsor_page` flag and renders the page. Tier cards take plain props from `sponsor.tiers`. The start button calls `sponsor.checkout` and sends the player to the hosted page.

**Tech Stack:** React 19, Next.js 16 App Router, tRPC 11 client, Tailwind 4 tokens, `src/shared/components/ui/` and `src/shared/components/crayon/`, Storybook, Playwright with `@axe-core/playwright`.

**Spec:** `.kiro/specs/sponsor-and-cosmetics/requirements.md` and `design.md`. Owner: Zhong Yan (`@tanzhongyan`); UI built by Claude Opus 5.5.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- Copy comes from `docs/design/cosmetics.md` section 4 plus "Bonus points buy the same things as points you earn."
- Gold is for sponsor items only. Every state is text, never colour alone.
- Click-through checks run at 375 px and 1440 px, in Light and Dark, with the axe check passing.

## Tasks

- [ ] F1. (FE, Opus 5.5) Sponsor page
  - Files: create `src/features/sponsor/components/tier-card.tsx`, `tier-card.stories.tsx`, `sponsor-page.tsx`, `src/app/sponsor/page.tsx`, `loading.tsx`, `error.tsx`, `e2e/sponsor.spec.ts`
  - Produces: three tier cards with price, item name, kind, image, bonus points and Start; the age checkbox "I am 18 or older, or a parent or guardian agrees to this purchase" above the tiers, with every Start disabled until it is ticked; `ageConfirmed: true` sent with `sponsor.checkout`; "Owned" on a held tier; a link prompt for guests; the closed page when `sponsor_page` is off; the looks-only line; no `RedeemDialog` on the page
  - Check: at 375 px and 1440 px, Light and Dark: open `/sponsor`, press Start on SGD 5 as a guest and see the link prompt; as a linked player see Start disabled, tick the age checkbox with the keyboard, press Start and reach the fixture checkout URL; see "Owned" on a tier you hold, turn the flag off and see the closed page; axe passes on each
  - Proof: `bunx playwright test e2e/sponsor.spec.ts`
  - _Requirements: 6.1, 6.5, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.14_

- [x] F2. (FE, Opus 5.5) Art for the new items
  - Files: create `public/cosmetics/duck-scoop.svg`, `map-trowel.svg`, `moon-rock-pick.svg`, `sock-puppet.svg`, `peekaboo-owl.svg`, `lantern-lou.svg`, `rainbow-smear.svg`, `hourglass-pencil.svg`, `comet-crayon.svg`, `crust-frame.svg`, `keyhole-frame.svg`, `party-streamers.svg`, `playtester-ribbon.svg`
  - Produces: one SVG per new item in the Crayon World style, light and dark readable, from the looks in `catalogue.md`
  - Check: at 375 px and 1440 px, Light and Dark: open `/shop` on All and see each new item's art on its card and in Try it on; axe passes
  - Proof: `bun run test:unit src/features/cosmetics` (the S3 seed test checks that every seed image exists)
  - _Requirements: 1.7, 1.10_
