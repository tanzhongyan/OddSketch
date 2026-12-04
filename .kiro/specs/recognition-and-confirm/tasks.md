# Implementation Plan: recognition-and-confirm

**Goal:** Build the browser Recognizer on the vector Model_Input, the inference throttle, the live guess, the always-on Submit_Button and the spike S1 bench, with a fake Recognizer so every screen and story works offline.

**Architecture:** A pure vector rasteriser and a pure throttle sit under a framework-free loop. A Web Worker holds TF.js and the model. React hooks and components are thin wiring. See `design.md`.

**Tech Stack:** TypeScript strict, React 19, Web Workers, TF.js (core, layers, CPU and WebGL backends), Vitest, `fast-check`, Storybook 10, Playwright with `@axe-core/playwright`.

**Spec:** `.kiro/specs/recognition-and-confirm/requirements.md` and `design.md`.

**Split:** FE is Zhong Yan, BE is Weishen. Tasks marked (BE) are listed so the dependency is visible; this plan does not build them. UI tickets are built by Claude Opus 5.5 (S55).

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- Client files start with `"use client"` and never import `~/server/**` or `server-only`.
- Pure files import no React, no DOM and no worker globals.
- Model choice stays open until spike S1 reports (R1.4). Only `constants.ts` and the worker name the model.
- Stories and tests use the fake Recognizer only.
- No file reads a confidence to gate a submit, a display or a score (S44, S60).
- Each UI ticket's click-through runs at 375 px and 1440 px, in Light and Dark, plus the axe check on the same page at both widths and themes. A screenshot alone never counts.
- Commits: Conventional Commits, explicit paths, never `git add -A`.
- Shared file: task 7 removes the confidence check from `src/features/ghost-rooms/testing/mock-room.ts` before room-realtime-do task 2 moves the mock's rules into the contract.

## Tasks

- [x] 1. Design and plan
  - Files: `.kiro/specs/recognition-and-confirm/design.md`, `tasks.md`
  - _Requirements: 1.1, 1.7, 3.1_

- [x] 2. Vector Model_Input
  - Files: create `DR/vector-input.ts`, `DR/vector-input.test.ts`, `DR/vector-input.property.test.ts`; modify `DR/constants.ts` (add `QD_SIDE`, `QD_PADDING`, `QD_LINE_WIDTH`, `SUPERSAMPLE`, `SCALE_TOLERANCE`; drop `INK_MARGIN`); move the crop and area average of `DR/preprocess.ts` into `DR/bench/raster-input.ts` without the square-root lift, and delete `DR/preprocess.ts` and `DR/preprocess.test.ts`
  - Produces: `vectorInput(strokes: readonly Stroke[]): Float32Array | null`; `rasterInput(image: RasterImage): Float32Array | null` for the bench only
  - Tests (fixed stroke sets): no ink and eraser-only give `null`; a single dot is a centred round blob; a horizontal line sums to 1 to 2 in the middle column at three lengths and two pen sizes; an Eraser_Stroke over half a line removes that half; recoloured and resized strokes give equal arrays; a doodle drawn at 40 px and at 200 px across differ by at most `SCALE_TOLERANCE` per cell; every value lies in 0 to 1. Properties P1 to P4 of the design.
  - Proof: `bun run test:unit src/features/doodle-recognition/vector-input`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 8.7_

- [x] 3. Throttle and recognition loop
  - Files: `DR/inference-throttle.ts`, `DR/recognition-loop.ts` and their tests
  - Produces: `createInferenceThrottle`, `createRecognitionLoop`
  - Proof: `bun run test:unit src/features/doodle-recognition` (fake clock)
  - _Requirements: 3.2, 3.3, 3.4, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12_

- [x] 4. Worker, model and client wrapper
  - Files: `DR/worker/protocol.ts`, `DR/worker/recognizer.worker.ts`, `DR/recognizer.ts`, `public/models/doodlenet/*`, `public/models/doodlenet/NOTICE`, `package.json`
  - Produces: `recognizeDoodle`, `preloadRecognizer`, worker created lazily on first call
  - Proof: `make build` and a check that the TF.js code sits in a worker chunk, not in the page chunks
  - _Requirements: 1.1, 1.2, 1.7, 3.1_

- [x] 5. Strokes in the public contract
  - Files: modify `DR/types.ts` (`recognizeDoodle(strokes)`, `RecognitionSource.strokes()`; drop `pixels()`), `DR/recognizer.ts` (call `vectorInput`), `DR/testing/fake-recognizer.ts`, `DR/testing/fake-recognizer.test.ts`, `DR/recognition-loop.ts`, `DR/recognition-loop.test.ts`, `DR/hooks/use-recognizer.ts`, `DR/model.test.ts`; modify `src/features/canvas-engine/hooks/use-drawing-canvas.ts` (`recognitionSource.strokes()` returns the recorder's strokes; `isEmpty()` is true with no Ink_Stroke points); modify `src/features/daily-dig/components/recognizer-bridge.tsx` and every other caller of `recognizeDoodle` found by `rg "recognizeDoodle|pixels\(\)" src`
  - Produces: the contract of design "Frontend contract", named in TRACKER T1
  - Proof: `bun run test:unit src/features/doodle-recognition`
  - _Requirements: 1.2, 2.1, 3.5, 8.7_

- [x] 6. Hook, context and fake Recognizer
  - Files: `DR/testing/fake-recognizer.ts`, `DR/recognizer-context.tsx`, `DR/hooks/use-recognizer.ts`, `src/features/canvas-engine/hooks/use-drawing-canvas.ts`, `.storybook/mock-providers.tsx`
  - Produces: `createFakeRecognizer(script)`, `RecognizerProvider`, `useRecognizer`
  - Proof: `make stories-build`
  - _Requirements: 3.5, 3.6, 3.7, 3.8_

- [x] 7. (FE, Opus 5.5) Top-1 always: no confidence gate
  - Files: modify `src/shared/components/crayon/submit-state.ts` (kinds `empty`, `pending`, `ready`), `submit-state.test.ts`, `submit-button.tsx`, `submit-button.test.tsx`, `submit-button.stories.tsx`, `guess-bubble.tsx` (one style, no "Ghost thinks" state), `guess-bubble.stories.tsx`; modify `DR/components/recognition-controls.tsx` and its stories; modify `packages/shared/contract/rates.ts`, `rates.test.ts`, `purity.test.ts` (remove `CONFIRM_CONFIDENCE_MIN`); modify `src/features/ghost-rooms/testing/mock-room.ts` (accept on Class_List and Tombstone only); modify `src/features/daily-dig/validity.ts` and `validity.test.ts` as daily-dig task 4 specifies
  - Produces: the Submit_Button table of the design; `rg CONFIRM_CONFIDENCE_MIN` prints nothing
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/daily`, press Dig, draw one short scribble and see "Bury it: <label>" enabled as soon as the first guess shows, whatever its confidence; clear and see "Draw something"; press "Bury it" and see the dig. Open a mock room (`make mock-rooms`), take the Holder turn and see "Pass it: <label>" enabled after one stroke. Run the axe check on `/daily` and the room page at both widths and themes.
  - Proof: `bun run test:unit src/shared/components/crayon packages/shared/contract src/features/daily-dig/validity.test.ts`
  - _Requirements: 3.6, 4.5, 6.1, 6.2, 6.3, 6.4, 6.7, 7.1, 7.9_

- [x] 8. (FE, Opus 5.5) S1_Bench input comparison
  - Files: create `DR/bench/bench-set.ts`, `DR/bench/bench-set.test.ts`; modify `DR/benchmark.ts`, `DR/benchmark.test.ts` (samples and verdicts per input kind, `vector` and `raster`), `DR/components/s1-benchmark.tsx`, `src/app/dev/s1/page.tsx`
  - Produces: record, import, export, run and compare of design "S1_Bench"; `parseBenchSet`, `serialiseBenchSet`; the barrel exports nothing from `bench/`
  - Click-through: at 375 px and 1440 px, in Light and Dark, open `/dev/s1`, draw a cat, pick `cat`, add it, draw a house, pick `house`, add it, export the set, reload, import the file, run the bench, read top-1, top-3 and timings for both inputs, then select the cat and compare the two 28×28 grids and their top 3. Import a file with an unknown label and read the error. Run the axe check on `/dev/s1` at both widths and themes.
  - Proof: `bun run test:unit src/features/doodle-recognition/bench src/features/doodle-recognition/benchmark.test.ts`
  - _Requirements: 1.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

- [ ] 9. Spike S1 run and record, owner step (open: owner step; run spike S1 on a phone with 200 doodles)
  - Files: modify `.kiro/specs/TRACKER.md` (T1b) and `GAME_DESIGN.md` (Q4 notes only; the owner closes Q4)
  - Owner step, no Proof: Zhong Yan runs `/dev/s1` on 200 team doodles on a mid-range phone and writes the results into T1b and the Q4 notes
  - Check: T1b and the Q4 notes each list, for the vector and the raster input, the top-1 and top-3 accuracy, the median and 95th percentile inference time and the model size. Each pass bar of Requirement 1.5 is marked passed or failed.
  - _Requirements: 1.4, 1.5, 1.6_

- [x] 10. (BE) Prompt data and label export
  - Files: contract package prompt data module and `MODEL_LABELS` export (R5.5)
  - Blocked on: daily-dig task 1. The frontend keeps `DR/model-labels.ts` until the contract exports the list, then switches the import.
  - Proof: `bun run test:unit packages/shared/contract`
  - _Requirements: 5.1, 5.2, 5.5_

- [x] 11. (BE) Server Outcome from label only
  - Files: daily router (daily-dig task 14), Room_DO `submit` handler (room-realtime-do)
  - Produces: `confirmed` exactly when the label is in the Class_List and, in a room, not a Tombstone; the confidence is stored and never read for a decision
  - Proof: `bun run test --project=db src/features/daily-dig/server/service.db.test.ts`
  - _Requirements: 5.6, 5.7, 6.9, 7.3, 7.5_
