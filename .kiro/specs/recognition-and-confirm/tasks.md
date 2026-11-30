# Implementation Plan: recognition-and-confirm

**Goal:** Build the browser Recognizer, the inference throttle, the live guess and the Submit_Button wiring, with a fake Recognizer so every screen and story works offline.

**Architecture:** A pure preprocessing function and a pure throttle sit under a framework-free loop. A Web Worker holds TF.js and the model. React hooks and components are thin wiring. See `design.md`.

**Tech Stack:** TypeScript strict, React 19, Web Workers, TF.js (core, layers, CPU and WebGL backends), Vitest, `fast-check`, Storybook 10.

**Spec:** `.kiro/specs/recognition-and-confirm/requirements.md` and `design.md`.

**Split:** FE is Zhong Yan, BE is Weishen. Tasks marked (BE) are listed so the dependency is visible; this plan does not build them.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- Client files start with `"use client"` and never import `~/server/**` or `server-only`.
- Pure files import no React, no DOM and no worker globals.
- Model choice stays open until spike S1 reports (R1.4). Only `constants.ts` and the worker name the model.
- Stories and tests use the fake Recognizer only.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Tasks

- [x] 1. Design and plan
  - Files: `.kiro/specs/recognition-and-confirm/design.md`, `tasks.md`
  - _Requirements: 1.1, 1.8, 2.1_

- [ ] 2. Preprocessing and top guesses
  - Files: create `DR/preprocess.ts`, `DR/top-guesses.ts`, `DR/model-labels.ts`, `DR/constants.ts`, `DR/types.ts` and their tests
  - Produces: `preprocessDoodle(pixels)`, `topGuesses(probabilities, labels, k)`, `MODEL_LABELS`
  - Proof: `bun run test:unit src/features/doodle-recognition`
  - Property tests: P1 (position invariance), P5 (ordering)
  - _Requirements: 1.2, 1.7, 2.12, 7.7_

- [ ] 3. Throttle and recognition loop
  - Files: create `DR/inference-throttle.ts`, `DR/recognition-loop.ts` and their tests
  - Produces: `createInferenceThrottle`, `createRecognitionLoop`
  - Proof: `bun run test:unit src/features/doodle-recognition` (fake clock)
  - Property tests: P2, P3, P4
  - _Requirements: 2.2, 2.3, 2.4, 2.7, 2.8, 2.9, 2.10, 2.11_

- [ ] 4. Worker, model and client wrapper
  - Files: create `DR/worker/protocol.ts`, `DR/worker/recognizer.worker.ts`, `DR/recognizer.ts`, `public/models/doodlenet/*`, `public/models/doodlenet/NOTICE`; modify `package.json`
  - Produces: `recognizeDoodle`, `preloadRecognizer`, worker created lazily on first call
  - Proof: `make build` and a check that the TF.js code sits in a worker chunk, not in the page chunks
  - _Requirements: 1.1, 1.2, 1.8, 2.1_

- [ ] 5. Hook, context and fake Recognizer
  - Files: create `DR/testing/fake-recognizer.ts`, `DR/recognizer-context.tsx`, `DR/hooks/use-recognizer.ts`; modify `src/features/canvas-engine/hooks/use-drawing-canvas.ts` (add `recognitionSource`); modify `.storybook/mock-providers.tsx`
  - Produces: `createFakeRecognizer(script)`, `RecognizerProvider`, `useRecognizer`; tRPC mocks resolve from route fixtures by path
  - Proof: `make stories-build`
  - _Requirements: 2.5, 2.6, 2.7, 2.8_

- [ ] 6. Controls and accessibility
  - Files: modify `src/shared/components/crayon/guess-bubble.tsx`, `submit-button.tsx` and their tests and stories; create `DR/components/recognition-controls.tsx`, `DR/index.ts`
  - Produces: throttled polite announcements, focus kept when the button changes state, `RecognitionControls`
  - Proof: `make verify`
  - _Requirements: 5.1, 5.2, 5.3, 6.1, 6.9_

- [ ] 7. (BE) Prompt data and label export
  - Files: contract package prompt data module and `MODEL_LABELS` export (R4.5)
  - Blocked on: daily-dig prompt pipeline. The frontend keeps `DR/model-labels.ts` until the contract exports the list, then switches the import.
  - _Requirements: 4.1, 4.2, 4.5_

- [ ] 8. (BE) Server Outcome from label and confidence
  - Files: daily router, Room_DO `submit` handler
  - Blocked on: fe-be-contract K1 to K3.
  - _Requirements: 5.9, 6.3, 6.5_
