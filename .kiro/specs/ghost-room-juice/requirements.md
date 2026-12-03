# Ghost room juice: requirements

Owner: WeiShen. Status: approved design (2026-12-03), spec for approval.
Owner's screenshot of today's room: /Users/sklo/.kiro/crew/uploads/c92478d6056e4d41bcfe44d98437e52a_pasted-image-20261203-171612573.png
Approved demo: pumpkin "D+ with sound" (stress stages, cracks, wind-up, freeze, rind rain, POP!, Web Audio).

## R1 Longer fuse

1. `fuseSeconds` limits SHALL be min 8, max 60, default 30 (was 8 / 30 / 15).
2. The host can still set it in the room settings form; the form reads the limits, so 60 is reachable.
3. `fuseShrinkSeconds` stays as today (0 to 3, default 1) and `FUSE_FLOOR_MS` stays 6000.
4. Server (workers) and client SHALL use the same shared limits; a 60s room passes validation end to end.

## R2 Things that count in rooms

1. The match screen SHALL show a "Things that count" box listing every label in `turn.classes`, as the daily dig does.
2. The Ghost's current guess SHALL be ticked and highlighted.
3. Labels in `tombstones` SHALL be shown crossed out and dimmed (still listed, so players learn they are used).
4. Everyone in the room sees it (drawer and watchers).
5. At 1180px and wider it sits in the left column under Tombstones. Below that it folds behind a "Things that count (N)" button, like the daily dig on phones.
6. The rest of the layout stays as the approved mockup: room card, tombstones, pumpkin and seconds column, canvas, chat.

## R3 Pumpkin look and stress

1. The pumpkin SHALL be redrawn: 3 lobes (two outer #pumpkin, a lighter middle), a curved green stem and a leaf, crayon outlines.
2. Stages by share of fuse used (today's `balloonStage` cut points):
   | Stage    | Face                    | Cracks                   | Motion                                        |
   | -------- | ----------------------- | ------------------------ | --------------------------------------------- |
   | calm     | smile                   | none                     | slow breathe                                  |
   | wobbling | wide eyes, flat mouth   | none                     | wobble                                        |
   | worried  | brows down, frown       | 2 grow in                | fast shake, swell 6%                          |
   | panicked | tiny pupils, open mouth | 4 grow in, 2 sweat drops | hard shake, swell 12%, lobes turn pumpkin-hot |
3. Cracks draw in along their path (stroke dash) once, and stay.
4. Colour is never the only signal: face and cracks change per stage.

## R4 Pumpkin explosion (on "popped")

1. Wind-up 600ms: stem sparks, lobes go red, squash-and-stretch swell to 1.28.
2. Freeze 70ms: pumpkin turns pure white.
3. Burst: pumpkin hides; the pumpkin's box shakes 320ms; a yellow jagged star flashes 420ms; 12 curved rind pieces and 8 seeds fly up on arcs, fall, land with a small bounce on the box floor, then fade 0.9s after landing; the stem flips away; "POP!" pops in and fades by 1.4s.
4. Total under 2.5s; nothing keeps running after it.
5. "passed" keeps today's deflate.
6. Reduced motion: no movement at all; the pumpkin swaps to its cracked panicked face, then to a static "POP!" on popped.
7. The explosion pieces never cover the canvas or block taps (pointer-events none, drawn inside the pumpkin column's box with overflow visible only within the column).

## R5 Pumpkin sound

1. Made in code with Web Audio; no sound files.
2. Uses the dig's sound setting (`useSoundSetting`, off by default, same key), so one switch controls dig and rooms.
3. A 44px speaker button (the dig's `SoundToggle`) SHALL sit in the room's top bar, left of "Leave room", labelled "Sound".
4. Sounds:
   | Moment       | Sound                                        |
   | ------------ | -------------------------------------------- |
   | fuse running | tick every 1000 / 500 / 250 / 120ms by stage |
   | each crack   | short crackle                                |
   | wind-up      | rising fizz                                  |
   | burst        | low boom + high pop                          |
   | pieces land  | small patter clicks                          |
5. Sound off or no AudioContext: every call does nothing. Ticks stop when the turn ends, the tab hides, or the screen unmounts.

## R6 Phones

1. At 320px: no sideways scroll; canvas on top, then pumpkin and hint button; tap targets at least 44px.

## Out of scope

- Game rules, scoring and the room server logic, beyond the fuse limits.
