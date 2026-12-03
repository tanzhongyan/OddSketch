# Implementation Plan: dig-panel-width

**Goal:** The Daily Dig shaft keeps its drawing width during the dig.

**Spec:** `.kiro/specs/dig-panel-width/requirements.md` and `design.md`.

## Tasks

- [ ] 1. One grid for every phase
  - Files: modify `src/features/daily-dig/components/daily-round.tsx`; test `src/features/daily-dig/components/daily-round.test.ts`; may add a dig story to `src/features/daily-dig/components/daily-round.stories.tsx`
  - Step 1: write the failing test `ROUND_GRID_COLUMNS keeps the drawing widths`:

    ```ts
    it("ROUND_GRID_COLUMNS keeps the drawing widths", () => {
      expect(ROUND_GRID_COLUMNS).toContain("340px");
      expect(ROUND_GRID_COLUMNS).toContain("300px");
      expect(ROUND_GRID_COLUMNS).not.toMatch(/420px|520px/);
    });
    ```

  - Step 2: run `make test-unit`; expected FAIL
  - Step 3: export `ROUND_GRID_COLUMNS` and use it for every phase
  - Step 4: run `make test-unit`; expected PASS
  - Step 5: Storybook screenshots before and after at 1180, 1440 and 1920px
  - _Requirements: 1.1 to 1.4_
