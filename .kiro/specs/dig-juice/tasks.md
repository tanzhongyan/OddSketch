# Implementation Plan: Dig Juice

**Goal:** The shaft shows the equipped tool, each hit has swing, a 6px jolt, a white flash, 10 to 16 crumbs and a "+N m", layers, tiers and tools have their own effects, and optional sound is made in code.

**Architecture:** Pure helpers (`dig-tools.ts`, `dig-fx.ts`, `dig-sound.ts`) carry the numbers and are unit-tested. Small components draw them. `dig-scene.tsx` is the one integrator.

**Tech Stack:** React 19, Next.js, Tailwind, Vitest, fast-check, Storybook, Web Audio.

**Spec:** `.kiro/specs/dig-juice/requirements.md` and `design.md`.

## Global Constraints

- The dig ends within `DIG_MAX_MS` (3000ms); tap-to-skip still works.
- Reduced motion: no swing, jolt, flash, crumbs, sparks or crack; gem and "+m" fade in.
- Works from 320px wide up with touch; speaker button at least 44x44px; no sideways scroll.
- Sound off by default; no sound files in the repo; no new dependencies.
- No phone vibration.

## Review Focus

- A player who skips mid-dig: no more hits, crumbs or sounds play after the skip.
- A fail round (tier null): no gem, no "+m", one bonk, the shake stays.
- A guest, or profile.me failing: Wobble Spade, no error shown.
- An unknown or non-tool id from the server: the full Wobble Spade (name, picture, quirk, scoop style), no broken image.
- A 320px phone during the dig: the 56px tool, crumbs and "+N m" stay inside the shaft.

## Tasks

- [ ] 1. Equipped tool
  - Files: create `src/features/daily-dig/components/dig-tools.ts`, `dig-tools.test.ts`, `use-equipped-tool.ts`; modify `daily-page.tsx`; create `.kiro/specs/dig-juice/{requirements,design,tasks}.md` from the conductor's text.
  - Produces: `digToolFor(id: string | null | undefined): DigTool`, `BREAK_QUIRKS`, `useEquippedTool(): DigTool`.
  - Step 1: failing tests: `digToolFor("duck-scoop")` is `{ id: "duck-scoop", name: "Duck Scoop", breakQuirk: "the duck lets out one last squeak" }`; `digToolFor(undefined)` and `digToolFor("blobby")` (a character, not a tool) give the Wobble Spade; `digToolFor("no-such-tool")` gives the Wobble Spade; every tool id in `CATALOGUE_SEED` has a quirk in `BREAK_QUIRKS`.
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement. Quirks: wobble-spade "the blade chips into three crumbs"; big-spoon "the spoon bends into a sad U"; duck-scoop "the duck lets out one last squeak"; sandcastle-scoop "the tiny flag falls off"; pointy-pete "Pete's face goes cross-eyed"; twirly-drill "the swirl unwinds like a ribbon"; map-trowel "the map flaps away, X and all"; brrrt-hammer "it brrrts itself to a stop"; chonk-digger "the wheel pops off and wobbles away"; moon-rock-pick "the moon rock crumbles to dust"; candy-corn-pick "the candy corn snaps in half"; golden-spoon "the gold flakes off the bow"; espresso-auger "the bit spins off in a puff of steam"; spoke-pick "the spokes ping off one by one"; suds-scoop "it pops into a cloud of bubbles".
  - Step 4: `useEquippedTool` as design.md says; `daily-page.tsx` drops `STARTER_TOOL`.
  - Step 5: run `make test-unit`; expected PASS. Commit.
  - _Requirements: 1.1-1.4_

- [ ] 2. Sound engine
  - Files: create `dig-sound.ts`, `dig-sound.test.ts`, `use-sound-setting.ts`, `use-sound-setting.test.ts`, `sound-toggle.tsx`, `sound-toggle.stories.tsx`.
  - Produces: `digSound`, `createDigSound`, `HitVoice`, `useSoundSetting`, `SoundToggle` exactly as design.md says.
  - Step 1: failing tests with a fake AudioContext: disabled makes no nodes; enabled `hit("scoop")` starts at least one source that stops within 0.4s; `ding(5)` uses a higher frequency than `ding(0)`; `createDigSound(() => null)` never throws on any call; the setting reads "off" by default and persists "on".
  - Step 2: run `make test-unit`; expected FAIL.
  - Step 3: implement; Step 4: `make test-unit` PASS; commit.
  - _Requirements: 6.1-6.5, 7.3_

- [ ] 3. Hit effects, layer, gem, tool moves and wiring
  - Files: create `dig-fx.ts`, `dig-fx.test.ts`, `dig-tool.tsx`, `dig-crumbs.tsx`, `tier-gem.tsx`; modify `motion.ts`, `shaft-column.tsx`, `dig-scene.tsx`, `daily-round.tsx`, `dig-scene.stories.tsx`, `daily-round.stories.tsx` if its tool fixture needs it.
  - Consumes: `DigTool` ids from task 1 (no import needed); task 2's `digSound`, `HitVoice`, `SoundToggle` (wire them only after task 2's commit is on main).
  - Step 1: failing tests: `moveStyleOf` for every row of R5 and `"unknown"` gives scoop; `metresPerHit` sums to `toMetres - fromMetres` and has `blocks` entries (property test with fast-check over tiers and metre totals 0..2000), empty for a fail; `crumbsFor` gives 10 to 16 crumbs inside the ranges, and the same seed gives the same crumbs; `hitAt(plan, plan.blocks)` is 1.
  - Step 2: `make test-unit` FAIL; Step 3: implement `dig-fx.ts` and the motion constants; Step 4: PASS.
  - Step 5: components and `ShaftView`/`ShaftColumn` props as design.md says; `dig-scene.tsx` integration; reduced motion paths.
  - Step 6: after task 2 is on main, wire sound and the speaker button.
  - Step 7: stories (5 move styles, reduced motion, 320px). Open Storybook at 320px and 1180px and check nothing spills out of the shaft.
  - Step 8: `make test-unit`, lint and typecheck PASS; commit.
  - _Requirements: 2.1-2.4, 3.1, 4.1-4.2, 5.1-5.2, 6.1-6.3, 7.1-7.3_

- [ ] 4. Batch gate
  - After 1 to 3 are committed and reviewed: the real pre-push hook twice in a row, nothing else on the DB, both exit 0. Tick tasks 1 to 4.
