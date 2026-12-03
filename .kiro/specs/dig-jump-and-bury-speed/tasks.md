# Tasks (branch fix/daily-dig-jump-and-bury-speed, cut from main after batch 2 merges)

Two chats in parallel, no shared files.

## Chat 1: canvas jump (R1). Files: guess-bubble.tsx (+test, +stories), recognition-controls.tsx (+test), daily-round.tsx (+test)

- [ ] 1.1 Test first: GuessBubble with `reserve` and no guess renders invisible + aria-hidden, not `hidden`; without `reserve` unchanged. Red, then green.
- [ ] 1.2 RecognitionControls passes `reserveGuess`. Test.
- [ ] 1.3 daily-round playing branch: reserveGuess + fixed block height at >=700 px. Test the class is there.
- [ ] 1.4 Measured check (Playwright on a Storybook story or the dev page): canvas bounding box equal before and after the first guess and the power-up status, at 700 and 1180, light. Before/after shots at 320, 700, 1180 (label fixture shots).
- [ ] 1.5 make test-unit, lint, typecheck on own files; commit own paths.

## Chat 2: bury speed (R2). Files: daily-dig/server/service.ts, service.db.test.ts

- [ ] 2.1 DB test first: submitDaily result deep-equals resultFromRow(stored row) for: normal round; first round with streak bonus; capped round (daily points cap reached, credited < depth); off-theme and timed-out round (depth 0); repeat send (conflict). Run red where it can fail, then green.
- [ ] 2.2 Build the Result in memory as in design.md; remove the 5 reads.
- [ ] 2.3 make test (DB) with nothing else using the DB, make test-unit; commit own paths.

## Gate

Fresh test chat: lefthook run pre-push twice, nothing else running. Failures go to a new fix chat. Conductor pushes the branch; WeiShen merges.
