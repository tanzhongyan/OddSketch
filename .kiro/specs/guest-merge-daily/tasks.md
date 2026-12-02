# Guest merge moves daily history: tasks

Copy this folder to `.kiro/specs/guest-merge-daily/` first. Allowed files: the three files of that folder, `src/features/auth/server/merge-guest.ts`, `src/features/auth/server/merge-guest.db.test.ts`, `.kiro/specs/app-shell-and-comfort/requirements.md`, `.kiro/specs/app-shell-and-comfort/design.md`, `.kiro/specs/app-shell-and-comfort/tasks.md` (only the lines named in requirements.md "Spec text changes"; never edit any "(FE, Opus 5.5)" item).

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
