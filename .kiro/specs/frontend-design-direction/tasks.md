# Implementation Plan: frontend-design-direction

**Goal:** Turn `docs/design/DESIGN.md` into code: Crayon World tokens, the Light, Dark and Auto theme switch, the three fonts and the first shared crayon components with stories.

**Architecture:** `packages/shared/tokens.ts` stays the one colour source. `make tokens` writes the CSS variables and the Tailwind colour map. Crayon components wrap the primitives in `src/shared/components/ui/` and use tokens through Tailwind classes only.

**Tech Stack:** Next.js 16, React 19, Tailwind CSS 4, shadcn/ui on Base UI, `next-themes`, `next/font/google`, Storybook 10, Vitest, `fast-check`, Playwright.

**Spec:** `.kiro/specs/frontend-design-direction/requirements.md` and `design.md`. Conflicts D1 to D6 are listed at the end of `design.md`.

**Side:** every task is FE (Zhong Yan, `@tanzhongyan`). Only Claude Opus 5.5 at medium effort does these tasks (decision S55); any other model stops and hands the task back.

## Global Constraints

- Gates: `make verify` while working, `make check` before merging.
- Open `docs/design/prototypes/dir-2.html` first and match it. Take colours only from token names; never write a raw hex in product code.
- Brush font at 22 px or larger only; body text 16 px.
- The submit verb is `Bury it` in the Daily and `Pass it` in rooms (decision S59).
- Every animation has a reduced-motion version (`motion-reduce:`); timings come from `docs/design/motion-and-strata.md`.
- No new dependency. The radio group uses the existing `@base-ui/react`.
- Check 375 by 812, 1440 by 900 and 1920 by 1080 in both themes for anything that renders.
- Commits: Conventional Commits, explicit paths, never `git add -A`.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "9"] },
    { "id": 1, "tasks": ["2", "3"] },
    { "id": 2, "tasks": ["4", "5", "6"] },
    { "id": 3, "tasks": ["7"] },
    { "id": 4, "tasks": ["8"] }
  ]
}
```

| Task | Needs                    |
| ---- | ------------------------ |
| 1    | nothing                  |
| 2    | 1                        |
| 3    | 1                        |
| 4    | 2                        |
| 5    | 2, 3                     |
| 6    | 2, 3                     |
| 7    | 6, fe-be-contract task 1 |
| 8    | 4, 5, 6, 7               |
| 9    | nothing                  |

## Tasks

- [ ] 1. (FE) Token pipeline writes the Tailwind colour map
  - Files: modify `scripts/generate-tokens.ts`, `src/styles/globals.css`, `packages/shared/tokens.ts`, `packages/shared/tokens.test.ts`; regenerate `src/styles/generated/tokens.css`
  - Produces: the generated file holds `:root`, `.dark`, an `@theme inline` block with `--color-<name>: var(--<name>)` for every token, and `color-scheme: light` and `dark`; the hand-written `--color-*` lines leave `globals.css`; `tokens.ts` exports `oklchToSrgb` from its existing luminance math
  - Proof: `make verify`
  - _Requirements: 2.3_

- [ ] 2. (FE) Crayon World token values
  - Files: modify `packages/shared/tokens.ts` and `packages/shared/tokens.test.ts`; regenerate `src/styles/generated/tokens.css`
  - Produces: Light and Dark values for the template tokens per the design mapping, the new tokens (paper, brand, pumpkin, `mode-daily`, `mode-multiplayer`, `mode-draw` and their `-ink` tokens, sky, hole, strata, tiers, and the proposed extras of D4), the added contrast pairs, and the DESIGN.md sync test (properties P1 and P2); the `TEMPLATE-BRAND(colors)` note goes
  - Proof: `make verify`
  - _Requirements: 2.3, 2.4, 2.6, 4.3_

- [ ] 3. (FE) Self-hosted fonts
  - Files: create the planned fonts module in `src/styles/`; modify `src/app/layout.tsx` (replace the Geist loader with the fonts module), `src/styles/globals.css` (drop the Geist variables), `.storybook/preview.tsx`
  - Produces: Caveat Brush, Shantell Sans and Pixelify Sans through `next/font/google` with `display: "swap"`; Tailwind keys `font-sans`, `font-heading`, `font-pixel` with the fallbacks of the design; Storybook renders the same faces
  - Proof: `make build`
  - _Requirements: 2.2, 2.5_

- [ ] 4. (FE) Light, Dark and Auto
  - Files: modify `src/shared/components/theme-provider.tsx`, `src/shared/components/site-header.tsx`; create theme-choice.ts and its test in `src/shared/components/`, radio-group.tsx in `src/shared/components/ui/`, theme-switch.tsx and its story in `src/shared/components/`, and a theme spec in `e2e/`; delete `src/shared/components/theme-toggle.tsx`
  - Produces: `storageKey="oddsketch-theme"`, `ThemeChoice`, `toNextTheme`, `fromNextTheme`, `useThemeChoice`, `ThemeSwitch` in the top-bar settings menu (D1); the theme-choice unit test with the mapping and property P3; the e2e spec covers Auto following the system, a choice surviving reload, and no flash, and runs in `make e2e`
  - Proof: `bun run test:unit src/shared/components/theme-choice.test.ts`
  - _Requirements: 4.1, 4.2, 4.5, 4.6_

- [ ] 5. (FE) Sticker card, label tag, mode tape and mode header
  - Files: create sticker-card.tsx, label-tag.tsx, mode-tape.tsx, mode-header.tsx and a story file for each in the planned crayon folder under `src/shared/components/`
  - Produces: `StickerCard` (sticker, panel, dashed), `LabelTag`, `ModeTape` and `ModeHeader` for `daily`, `multiplayer` and `draw`, per the design table; stories show each variant and mode
  - Proof: `make stories-build`
  - _Requirements: 2.4, 2.5_

- [ ] 6. (FE) Crayon button and chip
  - Files: create crayon-button.tsx, chip.tsx and their stories in the crayon folder
  - Produces: `CrayonButton` with tones `primary`, `daily`, `multiplayer`, `draw`, hover tilt and press states, a dashed disabled state and a reduced-motion state; `Chip` with `aria-pressed` and the `brand-purple` selected state
  - Proof: `make stories-build`
  - _Requirements: 2.4, 2.5_

- [ ] 7. (FE) Guess bubble and submit button
  - Files: create guess-bubble.tsx, submit-state.ts, submit-state.test.ts, submit-button.tsx and stories for both components in the crayon folder
  - Produces: `GuessBubble` ("Ghost says", hidden with no guess, polite live region); `submitState` with the `empty`, `low` and `ready` states; `SubmitButton` with "Draw something", "Keep drawing" and "<verb>: <label>" (verb `Bury it` or `Pass it`, S59), the `offPrompt` mark, and `onSubmit` called with the guess shown; property P4; `CONFIRM_CONFIDENCE_MIN` imported from `@repo/shared/contract`
  - Proof: `bun run test:unit src/shared/components/crayon/submit-state.test.ts`
  - _Requirements: 2.5_

- [ ] 8. (FE) Live check and log
  - Files: modify `.kiro/log.md` (one line with the result)
  - Produces: every story from tasks 4 to 7 checked in Storybook at 375 px and 1440 px, in Light and Dark and with reduced motion, against `docs/design/prototypes/dir-2.html`; fixes go back into the task that owns the file. The visual review is manual
  - Proof: `make stories-build`
  - _Requirements: 2.4, 2.5, 4.3_

- [ ] 9. (FE) Asset pull request checklist
  - Files: modify `.github/pull_request_template.md` (one checklist line)
  - Produces: the line "- [ ] Cosmetics, animations or sound effects: the description links the `docs/design/DESIGN.md` section they follow."
  - Proof: `grep -F "DESIGN.md" .github/pull_request_template.md`
  - _Requirements: 3.2_
