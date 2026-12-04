# Guest merge moves daily history: tasks

Copy this folder to `.kiro/specs/guest-merge/` first. Allowed files: the three files of that folder, `src/features/auth/server/merge-guest.ts`, `src/features/auth/server/merge-guest.db.test.ts`, `.kiro/specs/app-shell-and-comfort/requirements.md`, `.kiro/specs/app-shell-and-comfort/design.md`, `.kiro/specs/app-shell-and-comfort/tasks.md` (only the lines named in requirements.md "Spec text changes"; never edit any "(FE, Opus 5.5)" item).

- [x] 1. Failing tests first
  - Write the tests in design.md "Tests" and run `bun run test src/features/auth/server/merge-guest.db.test.ts` against your own DB `OddSketch_merge` (Postgres must be running). See the new tests fail (red).
  - _Requirements: 1.1-1.4_

- [x] 2. Implement
  - Add the `dailySubmissions` update and the doc comment change from design.md.
  - Proof: the same command green, all old tests included.

- [x] 3. Spec text
  - Apply every edit in requirements.md "Spec text changes".

- [x] 4. Check and commit
  - `make check` on `OddSketch_merge` under the shared lock. No e2e.
  - One commit with explicit paths. A separate chat then reviews it.
  - Done 2026-12-03: `make check` exits 0 on main with this work in place.

## From guest-merge-on-switch

Files: src/features/account/components/account-menu.tsx (+ its test), src/shared/components/crayon/link-cta.tsx, link-cta.test.tsx.

- [x] 1 Test first: with fixtures=false, a Google return with a kept guest token calls account.mergeGuest once with that token; success shows the "came with you" toast, a throw shows "stayed behind". Red, then green.
- [x] 2 Same for afterEmailSignIn.
- [x] 3 Wire the live merge; remove the stub and comment.
- [x] 4 Update the card text and its test.
- [ ] 5 Shots of the conflict card at 320 and 1180, light and dark, before and after. (open: before and after shots not recorded)
- [x] 6 make test-unit, lint, typecheck on own files; commit own paths.
      Gate as usual (lefthook run pre-push twice, fresh chat).
