# Profile streak fix: tasks

Copy this folder to `.kiro/specs/profile-streak-fix/` first. Allowed files: the three files of that folder, `src/features/shop/trpc-ports.ts`, `src/features/shop/trpc-ports.test.ts`, `.kiro/specs/shop-and-profile/requirements.md` (only the two lines named in requirements.md), `.kiro/specs/fe-be-contract/tasks.md` (only task 30's checkbox and one note line).

- [x] 1. Failing tests first
  - Write the new cases and the property in `src/features/shop/trpc-ports.test.ts` (design.md "Tests"), with the clock argument.
  - Run `bun run test:unit src/features/shop/trpc-ports.test.ts` and see the new cases fail (red).
  - _Requirements: 1.1-1.4_

- [x] 2. Implement
  - Change `streak()` and the `createTrpcPorts` signature as in design.md.
  - Proof: `bun run test:unit src/features/shop/trpc-ports.test.ts` green.

- [x] 3. Spec text and tracker
  - Apply the two edits in requirements.md "Spec text changes".
  - In `.kiro/specs/fe-be-contract/tasks.md` tick task 30 and add under it: " - Done 2026-12-02: `make knip` reports no unused file or export; every fixture is still used by stories, tests or the `NEXT_PUBLIC_FIXTURE_PORTS` e2e-on-fakes mode, so nothing was deleted."
  - Before ticking, run `make knip` yourself and confirm it prints no unused files or exports. If it does, do not tick; report it.

- [x] 4. Check and commit
  - `make check` on your own DB `OddSketch_streak`, under the shared lock (see seed). No e2e.
  - One commit with explicit paths.
  - Done 2026-12-03: `make check` exits 0 on main with this work in place.
