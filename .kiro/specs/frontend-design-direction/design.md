# Design: frontend-design-direction

## Overview

Read `requirements.md` first. Requirement numbers (R2.3) refer to it. This design turns `docs/design/DESIGN.md` into code: token values in `packages/shared/tokens.ts`, the Light, Dark and Auto theme switch, the three fonts and a first set of shared crayon components with Storybook stories. Screens are out of scope; each pillar's frontend plan builds them from these pieces.

UI code in this spec is written only by Claude Opus 5.5 at medium effort (decision S55). Any other model stops and hands the task back.

### Requirement coverage

| Requirement            | Delivered by                                                                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1                     | `docs/design/prototypes/`: `dir-1.html`, `dir-2.html`, `dir-3.html`, `directions.md` and `spec.md`.                                                                                                                                                                                               |
| R2.1, R2.2             | `docs/design/DESIGN.md` and `docs/design/prototypes/direction-approved.md`.                                                                                                                                                                                                                       |
| R2.3, R2.4, R2.6       | Tasks 1 and 2: token values, contrast pairs and a test that keeps `tokens.ts` equal to DESIGN.md section 2.                                                                                                                                                                                       |
| R2.5                   | Tasks 3 to 7 build from DESIGN.md only.                                                                                                                                                                                                                                                           |
| R3.1, R3.3, R3.4       | Conditions on DESIGN.md being missing. DESIGN.md is the baseline, so asset work may start and the catalogue seed may carry art; no task implements them.                                                                                                                                          |
| R3.2                   | Task 9: a pull request template line asks asset pull requests for the DESIGN.md section they follow.                                                                                                                                                                                              |
| R4.1, R4.2, R4.5, R4.6 | Task 4.                                                                                                                                                                                                                                                                                           |
| R4.3                   | Task 2 (Dark token values).                                                                                                                                                                                                                                                                       |
| R4.4                   | The pillar animation tickets: daily-dig `tasks-frontend.md` F5 (dig scene and fail beat) and ghost-rooms `tasks-frontend.md` F6 (Fuse_Balloon), by the rule in the Theme switch section. Acceptance lines: daily-dig `tasks-frontend.md` check 9 and ghost-rooms `tasks-frontend.md` checks list. |

### Approaches

| Approach                                                                                                                                          | Trades off                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **A. Keep the template pipeline (`tokens.ts`, `make tokens`, Tailwind utilities) and add crayon wrappers over the existing primitives (chosen).** | Reuses `make contrast` and `make brand-check` as they are. Primitives stay template-shaped, so shadcn updates still apply. |
| B. Restyle the primitives in `src/shared/components/ui/` in place.                                                                                | Fewer files, but every admin and form screen turns crayon and template updates conflict. Rejected.                         |
| C. Port the prototype CSS as it is.                                                                                                               | Fast, but it holds raw hex values, which `make brand-check` and `make anti-slop` reject. Rejected.                         |

## Architecture

```text
packages/shared/tokens.ts ──make tokens──▶ src/styles/generated/tokens.css
   (oklch values, light and dark)            :root { --card: … }  .dark { --card: … }
                                             @theme inline { --color-card: var(--card) … }
                                                        │
src/styles/globals.css (fonts, radius) ◀── @import ─────┘
        │
Tailwind utilities (bg-card, text-mode-daily-ink, font-heading, font-pixel)
        │
src/shared/components/crayon/*  ──built on──▶ src/shared/components/ui/*
```

- `make tokens` writes the `:root` and `.dark` blocks, the `@theme inline` colour map and `color-scheme`, so a new token needs no hand edit. `globals.css` holds no `--color-*` line.
- `make contrast` reads `contrastPairs` in `tokens.ts`, which holds the pairs of DESIGN.md section 2.
- `make brand-check` rejects raw hex in CSS outside the generated file; the ast-grep rule rejects hex strings in TypeScript. Colours therefore live only in `tokens.ts` as `oklch()`.

### Fonts

`next/font/google` loads the three faces: it downloads the files at build time and serves them from the app's own domain, so no browser request goes to Google. A planned fonts module in `src/styles/` defines the three faces; `layout.tsx` and `.storybook/preview.tsx` both import it.

| Face          | Loader call                                                            | CSS variable           | Tailwind theme key | Fallback                               |
| ------------- | ---------------------------------------------------------------------- | ---------------------- | ------------------ | -------------------------------------- |
| Caveat Brush  | `Caveat_Brush({ weight: "400", subsets: ["latin"], display: "swap" })` | `--font-caveat-brush`  | `--font-heading`   | `"Segoe Print", cursive`               |
| Shantell Sans | `Shantell_Sans({ subsets: ["latin"], display: "swap" })`               | `--font-shantell-sans` | `--font-sans`      | `ui-sans-serif, system-ui, sans-serif` |
| Pixelify Sans | `Pixelify_Sans({ subsets: ["latin"], display: "swap" })`               | `--font-pixelify-sans` | `--font-pixel`     | `ui-monospace, monospace`              |

These are the only faces the app loads. The brush font is used at 22 px or larger only (DESIGN.md section 3).

### Theme switch

| Piece                 | File                                                     | Behaviour                                                                                                                                                                                                       |
| --------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provider              | `src/shared/components/theme-provider.tsx`               | `next-themes` with `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `storageKey="oddsketch-theme"`, `disableTransitionOnChange`.                                                                   |
| Choice mapping        | theme-choice.ts, planned, in `src/shared/components/`    | `type ThemeChoice = "light" \| "dark" \| "auto"`. `toNextTheme("auto")` is `"system"`; `fromNextTheme` maps back and turns any unknown value into `"auto"`. `useThemeChoice()` returns `{ choice, setChoice }`. |
| Radio group primitive | radio-group.tsx, planned, in `src/shared/components/ui/` | shadcn Base UI radio group over the existing `@base-ui/react` dependency. No new package.                                                                                                                       |
| Switch                | theme-switch.tsx, planned, in `src/shared/components/`   | Radio group labelled "Theme" with Light, Dark and Auto; arrow keys move the choice. It is the only theme control.                                                                                               |

- No flash: `next-themes` injects a blocking inline script that sets the `.dark` class from local storage or `prefers-color-scheme` before first paint. `src/app/layout.tsx` sets `<html suppressHydrationWarning>`.
- Auto follows the system setting live, because `next-themes` listens to the media query (R4.2).
- The choice is stored on the device under `oddsketch-theme` and needs no account (R4.5).
- Rule for R4.4, applied by the pillar animation tickets named in the coverage table: colours are CSS variables, so a stepped CSS animation shows the new theme on its next 125 ms step, and a canvas animation reads token colours with `getComputedStyle` at each beat instead of caching them at mount. Each of those tickets tests that a theme change mid-animation shows the new colour on the next beat.
- Storybook keeps its Light and Dark toolbar through `forcedTheme` in `.storybook/mock-providers.tsx`.

## Components and Interfaces

All planned files sit in a new crayon folder under `src/shared/components/`, one component per file with a story file next to it. Each story shows every state in Light and Dark through the toolbar. Components use tokens only through Tailwind classes, honour `motion-reduce:` (no tilt, lift or shake) and keep 44 px tap targets on phone.

| Component      | File              | Built on                        | Props                                                                                                     | DESIGN.md rule                                                                                     |
| -------------- | ----------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `CrayonButton` | crayon-button.tsx | `ui/button.tsx`                 | `tone: "primary" \| "daily" \| "multiplayer" \| "draw"`, `size: "md" \| "lg"`, Button props               | Button: 48 px, brush 24 px, hover tilt, press collapses the shadow, disabled dashed on `secondary` |
| `StickerCard`  | sticker-card.tsx  | `ui/card.tsx`                   | `variant: "sticker" \| "panel" \| "dashed"`                                                               | Sticker card: 3 px `border`, uneven radii, 4 by 5 px hard `shadow`                                 |
| `LabelTag`     | label-tag.tsx     | a `div` with the tag classes    | `tilt: "left" \| "right" \| "none"`, children                                                             | Label tag: 2.5 px border, corners 6 and 12 px, 2 by 3 px shadow, tilt about 1 degree               |
| `ModeTape`     | mode-tape.tsx     | a `span`                        | `mode: "daily" \| "multiplayer" \| "draw"`, `icon`, children                                              | Mode tape: brush 28 px (22 px on phone), tilt 2 degrees, `mode-*` fill and `mode-*-ink` text       |
| `ModeHeader`   | mode-header.tsx   | `ModeTape`, Next `Link`         | `mode`, `title`, `line`, `backHref`, `backLabel`                                                          | Mode header: tape, one short line, link back                                                       |
| `Chip`         | chip.tsx          | `ui/button.tsx`                 | `selected: boolean`, `onSelectedChange`, children; renders `aria-pressed`                                 | Chip: 44 px, uneven pill, selected `brand-purple` with white text                                  |
| `GuessBubble`  | guess-bubble.tsx  | a `p` with `aria-live="polite"` | `guess: { label: string; confidence: number } \| null`                                                    | Guess bubble: Pixelify 20 px, "Ghost says: **label**", hidden while there is no guess              |
| `SubmitButton` | submit-button.tsx | `CrayonButton`                  | `guess`, `canvasEmpty: boolean`, `verb: "Bury it" \| "Pass it"`, `offPrompt?: boolean`, `onSubmit(guess)` | Submit button: next to the guess bubble, always there while drawing                                |

`GuessBubble` shows labels with underscores turned into spaces (`hot_dog` shows as "hot dog").

### Submit button states

A planned pure function `submitState({ canvasEmpty, guess })` in submit-state.ts decides the state, so the button holds no rule of its own. The threshold is `CONFIRM_CONFIDENCE_MIN` from the contract package (fe-be-contract task 1). If that task has not landed, task 7 waits for it and defines no second copy.

| State   | When                                                                                  | Button                                                                        |
| ------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `empty` | the canvas is empty                                                                   | disabled, "Draw something", no guess shown                                    |
| `low`   | the canvas has strokes and the top guess is missing or below `CONFIRM_CONFIDENCE_MIN` | disabled, "Keep drawing"                                                      |
| `ready` | the canvas has strokes and the top guess is at or above the threshold                 | enabled, "<verb>: <label>"; a tap calls `onSubmit` with the exact guess shown |

The verb is `Bury it` in the Daily and `Pass it` for the room Holder (decision S59), so the Daily shows "Bury it: pizza" and a room shows "Pass it: bicycle". `offPrompt` adds the "off prompt" mark on a `ready` button and keeps it enabled (recognition-and-confirm R6.9). The shake on `submit_rejected` and the round flow belong to the pillar plans.

## Data Models

### Template tokens (existing names)

Values come from DESIGN.md section 2, converted from hex to `oklch()`. Tokens with no DESIGN.md role take the value of the role named in the right column.

| Token                                           | DESIGN.md role                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `background`, `foreground`                      | Page paper, Body text                                              |
| `card`, `card-foreground`                       | Sticker card, Card text                                            |
| `popover`, `popover-foreground`                 | same as `card`, `card-foreground`                                  |
| `primary`, `primary-foreground`                 | Primary button, its text                                           |
| `secondary`, `accent`, `muted`                  | Second panel, hover wash                                           |
| `secondary-foreground`, `accent-foreground`     | same as `foreground`                                               |
| `muted-foreground`                              | Secondary text                                                     |
| `border`, `input`                               | Outline and hard shadow                                            |
| `ring`                                          | Focus ring                                                         |
| `error`, `destructive`                          | Fail text                                                          |
| `destructive-foreground`                        | same as `card`                                                     |
| `success`                                       | Success text                                                       |
| `info`                                          | same as `brand-purple-ink`                                         |
| `warning`                                       | same as `pumpkin-ink`                                              |
| `chart-1` to `chart-5`                          | `mode-daily`, `mode-multiplayer`, `mode-draw`, `pumpkin`, `tier-4` |
| `sidebar`, `sidebar-foreground`                 | same as `card`, `foreground`                                       |
| `sidebar-primary`, `sidebar-primary-foreground` | same as `primary`, `primary-foreground`                            |
| `sidebar-accent`, `sidebar-accent-foreground`   | same as `secondary`, `foreground`                                  |
| `sidebar-border`, `sidebar-ring`                | same as `border`, `ring`                                           |

### New tokens

| Group           | Tokens                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paper           | `paper-line`, `paper-margin`, `shadow`, `chip`                                                                                                        |
| Brand           | `brand-purple`, `brand-purple-ink`, `brand-purple-foreground` (white text on the purple chip; proposed, DESIGN.md names no token)                     |
| Pumpkin         | `pumpkin`, `pumpkin-hot`, `pumpkin-ink`                                                                                                               |
| Mode accents    | `mode-daily`, `mode-daily-ink`, `mode-multiplayer`, `mode-multiplayer-ink`, `mode-draw`, `mode-draw-ink` (same value in both themes)                  |
| World           | `sky-scene`, `hole`, `stratum-1` to `stratum-9`, `stratum-hatch-1` to `stratum-hatch-9`                                                               |
| Tiers           | `tier-1` to `tier-6` (same value in both themes)                                                                                                      |
| Proposed extras | `wood` and `wood-ink` (room signpost planks and their text), `sponsor-gold` (sponsor items). DESIGN.md gives these values in prose but names no token |

DESIGN.md rows 2 to 9 of the strata table name only `stratum-N`; their second value is `stratum-hatch-N`. A Dark cell that says "same" takes the Light value. The mode accent table gives one fill and one text value for both themes.

The 16 drawing-palette colours and the canvas paper are not tokens. They belong to canvas-engine `PALETTE` and are identical in both themes (R2.6).

### Contrast pairs added to `tokens.ts`

| Foreground                | Background         | Minimum |
| ------------------------- | ------------------ | ------- |
| `muted-foreground`        | `background`       | 4.5     |
| `muted-foreground`        | `card`             | 4.5     |
| `muted-foreground`        | `secondary`        | 4.5     |
| `brand-purple-foreground` | `brand-purple`     | 4.5     |
| `mode-daily-ink`          | `mode-daily`       | 4.5     |
| `mode-multiplayer-ink`    | `mode-multiplayer` | 4.5     |
| `mode-draw-ink`           | `mode-draw`        | 4.5     |
| `brand-purple-ink`        | `card`             | 4.5     |
| `error`                   | `card`             | 4.5     |
| `success`                 | `card`             | 4.5     |
| `pumpkin-ink`             | `card`             | 4.5     |
| `wood-ink`                | `wood`             | 4.5     |
| `border`                  | `card`             | 3.0     |

The template's pairs stay in the list.

## Error Handling

| Case                                     | Behaviour                                                                                                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Stored theme value is missing or unknown | `fromNextTheme` returns `"auto"`.                                                                                           |
| Local storage is blocked                 | `next-themes` falls back to the system setting for the session; nothing throws.                                             |
| A font fails to load                     | `display: "swap"` keeps the fallback stack of the fonts table.                                                              |
| A token pair falls below its minimum     | `make contrast` and the tokens unit test fail.                                                                              |
| `tokens.ts` and DESIGN.md disagree       | The tokens unit test fails and names the token. The fix goes in the file that is wrong; a DESIGN.md change needs the owner. |
| `guess` is null                          | `GuessBubble` renders nothing visible and keeps its live region.                                                            |

## Testing Strategy

- `packages/shared/tokens.test.ts`: contrast in both themes and the DESIGN.md sync check (P2). The test reads `docs/design/DESIGN.md` at run time, so no hex value is copied into TypeScript.
- A theme-choice test next to theme-choice.ts: the mapping and P3.
- A submit-state test next to submit-state.ts: the three states and P4.
- A planned Playwright theme spec under `e2e/`: Auto follows an emulated `prefers-color-scheme`, a choice survives a reload, and the `.dark` class is on `<html>` before hydration.
- Storybook: one story file per component; `make stories-build` must pass. Task 8 also checks the stories by eye at 375 px and 1440 px in both themes and with reduced motion; that review is manual.
- `.github/pull_request_template.md` holds the asset checklist line of task 9; a `grep` proves it is there.
- `make tokens`, `make contrast` and `make brand-check` run inside `make verify`.

## Correctness Properties

- **P1. Contrast.** Every pair in `contrastPairs` meets its minimum in Light and Dark. Validates: 2.4.
- **P2. Tokens match DESIGN.md.** For every token row in DESIGN.md section 2, the `oklch()` value in `tokens.ts` converts back to the DESIGN.md hex within 1 per sRGB channel, in each theme. `tokens.ts` exports `oklchToSrgb`, built on its luminance math. Validates: 2.3, 2.6.
- **P3. Theme choice round-trip.** For every `ThemeChoice` c, `fromNextTheme(toNextTheme(c))` is c; for any other string, `fromNextTheme` is `"auto"`. Validates: 4.2, 4.6.
- **P4. Submit state.** For any `canvasEmpty` and any guess, the state is `ready` exactly when the canvas is not empty and the confidence is at least `CONFIRM_CONFIDENCE_MIN`, and a `ready` state carries the guess label unchanged. Validates: recognition-and-confirm R5.1 to R5.3.

## Conflicts for the owner

| #   | Conflict                                                                                                                                                  | Recommended default                                                                           | Answer                                                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | R4.1 and `docs/product/experience.md` put the theme choice in the top-bar settings menu; DESIGN.md sections 1 and 4 put a three-way toggle in the header. | The settings menu holds the `ThemeSwitch`; the header shows no second toggle.                 | Default adopted, BE owner confirms at C1                                                                                                 |
| D2  | DESIGN.md labels the room Holder's button "Pass it: bicycle"; recognition-and-confirm and ghost-rooms said `Bury it: <top guess>` in rooms too.           | `SubmitButton` takes the verb as a prop; the owner picks the room verb.                       | Settled by the owner, who approved the prototype: rooms use `Pass it: <top guess>`, the Daily uses `Bury it: <top guess>` (decision S59) |
| D3  | canvas-engine `PALETTE` (paper, Ink, Slate and so on) differs from the 16 colours and the canvas paper in DESIGN.md section 2.                            | DESIGN.md wins; canvas-engine updates `PALETTE` in its own task.                              | Default adopted, BE owner confirms at C1                                                                                                 |
| D4  | DESIGN.md gives wood, wood text, sponsor gold and white-on-purple values without token names.                                                             | The names in the New tokens table; add them to DESIGN.md section 2.                           | Default adopted, BE owner confirms at C1                                                                                                 |
| D5  | recognition-and-confirm has no frontend plan yet, and ghost-rooms lists the submit button under recognition-and-confirm.                                  | This spec builds `SubmitButton` and `GuessBubble` once; both pillars import them.             | Default adopted, BE owner confirms at C1                                                                                                 |
| D6  | This spec's tasks are frontend work, but fe-be-contract R4 gives every `tasks.md` to the backend owner in CODEOWNERS.                                     | Keep the Kiro file name `tasks.md`; add a CODEOWNERS line giving this file to `@tanzhongyan`. | Default adopted, BE owner confirms at C1                                                                                                 |
