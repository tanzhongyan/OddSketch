# Profile cosmetics row and picker: tasks

One worker (claude-haiku-5.5), after shop-rarity commits. Test first for every code step. Commit on local main with explicit paths.

Reconciled against shipped code on 2026-12-04: `slotsOf` and `pickerOf` in `view-model.ts`, `cosmetic-picker.tsx` and `inventory-grid.tsx` exist (commits 547e89e and aad02bf).

- [x] 1. Save these spec files into `.kiro/specs/shop-and-profile/`.
- [x] 2. Failing tests, then `slotsOf()` and `pickerOf()` in profile view-model.ts.
- [x] 3. Failing tests, then cosmetic-picker.tsx on the shared dialog.
- [x] 4. Failing tests, then the 4-slot inventory-grid.tsx; wire it in profile-client.tsx.
- [x] 5. Stories; check 320px, 700px, 1180px: no sideways scroll, 2x2 then 1 row, picker 3 then 4 per row.
- [x] 6. Run `make test-unit`, `make lint`, `make typecheck`; commit once with explicit paths.
