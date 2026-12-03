# Plan: cosmetics in play

Two workers, no shared files. Runs after completion-page, home-billboards (+room-buttons), ghost-room-juice and dig-juice have landed. Each task: tests first (run red), then code, `make test-unit`, lint, typecheck, commit on local main with explicit paths. DB tests are written, not run. Take scratch/oddsketch-gate.lock only for git add/commit and the migration-folder write. Check every screen at 320px, 700px and 1180px.

## Worker B: frames, character, the migration (run first)

- [ ] B1. Copy requirements.md and design.md into `.kiro/specs/cosmetics-in-play/`.
- [ ] B2. Migration (under the lock): nullable `frame varchar(64)` on daily submissions and Request entries; nullable `pen varchar(64)` on daily submissions and room turns (if room turns are stored). Update `src/server/db/schema.ts`. DB tests for the new columns. Commit B2 alone, then tell the conductor, because Worker A needs it.
- [ ] B3. Save the artist's equipped frame when a Daily Dig drawing or Request entry is submitted.
- [ ] B4. `src/features/cosmetics/components/framed-drawing.tsx` (frame SVG outside the drawing box; Doodle Box = today's border; unknown id = Doodle Box) with stories for every frame.
- [ ] B5. Use it in `billboard-slot.tsx`, `pinned-drawing-slot.tsx`, the Request entry views and `daily-summary.tsx`.
- [ ] B6. Ghost Rooms `player-roster.tsx` and `player-slot.tsx`: real character picture, Blobby fallback; stories with every character.
- Files: the above plus their tests and stories. Nothing in canvas-engine.

## Worker A: pens (starts after B2 is committed)

- [ ] A1. `src/features/canvas-engine/pen-effects/`: one pure painter per pen (crumbs, rainbow-smear, wobble-worm, hourglass-pencil, confetti-pop, comet-crayon, glow-snail, moonbeam-chalk, gold-leaf-crayon, bat-trail; plain-crayon none; unknown id none). Unit tests: same strokes + seed give the same output; particle cap 40 per stroke; reduced motion gives a still frame.
- [ ] A2. Effect layer in `canvas-frame.tsx` / `drawing-canvas.tsx` / `static-canvas.tsx` (replay inherits): second layer on top, pointer-events none. Test that pointer events still reach the base canvas and that `rasterizeStrokes` output is unchanged with any pen.
- [ ] A3. `tool-dock.tsx`: "Your pens" group, only with a non-starter pen owned; rarity border + glow; Plain always present; 44px targets; picking calls `cosmetics.equip`.
- [ ] A4. Wire it: Daily Dig drawing screen saves `pen` with the submission; Ghost Rooms drawer canvas and viewer canvas paint the drawer's `pen` from `playerSchema`. Replays use the stored pen.
- [ ] A5. Stories: toolbar with 0, 1 and many pens; each pen effect on a sample drawing; reduced motion.
- Files: canvas-engine files above, `pen-effects/`, the Daily Dig and Ghost Rooms canvas wiring files, their tests and stories. Not the roster files (Worker B).

## Conductor

- Full review of both workers (canvas and DB change). Batch end: full pre-push gate.

## Review fixes (conductor, 2026-12-03)

- Found: rooms ignore equipped looks. `packages/shared/contract/match/room-machine.ts` lines 412-413 set every joining player to `character: "ghost"` and `pen: "plain-crayon"`. So R1 and R3.5 need: the app adds the player's equipped `character` and `pen` to the signed room join pass, the Worker checks them like the other claims, and the room machine uses them (fallback to today's defaults when missing). Worker B owns this (contract + workers + join route), with tests in `make test-workers`.
- In Ghost Rooms the pen is the one equipped at join. The toolbar shows it, and a change made mid-room applies from the next room (so viewers never see a stale pen).
- Migration order: wait for sponsor-items' migration (0002) to be committed; this one is 0003. Only one worker edits `src/server/db/schema.ts` at a time.
- Completion page: the round cards are small (72px) drawings. The frame there is a thin version of the artist's frame around each card.

- Decided (WeiShen): option A. Completion-page 72px round cards get a thin frame. Keep daily-summary.tsx in R4.1 and B5.
