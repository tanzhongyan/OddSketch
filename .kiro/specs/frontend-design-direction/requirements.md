# Requirements Document

## Introduction

This spec fixes the order of frontend visual work. The frontend owner (`@tanzhongyan`) compared three HTML prototype directions. The owner chose **Crayon World** (`docs/design/prototypes/dir-2.html`), a kid's crayon on lined notebook paper, and the choice is the baseline in the design document `docs/design/DESIGN.md`. The app has three themes: Light, Dark and Auto. Game assets (cosmetics, animations, SFX) follow the chosen direction. The spec adds no runtime code.

Source documents for assets and motion: `docs/design/cosmetics.md` (cosmetic names, looks, prices and sprite sizes) and `docs/design/motion-and-strata.md` (strata, tiers, dig, fail, fuse and sound words). This spec links them and does not copy them.

Related specs: [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) (cosmetic catalogue), [fe-be-contract](../fe-be-contract/requirements.md) (ownership), [canvas-engine](../canvas-engine/requirements.md) (palette).

## Glossary

- **Direction**: One visual style, shown as a single self-contained HTML prototype.
- **Prototype_Folder**: The folder `docs/design/prototypes/`.
- **Chosen_Direction**: Crayon World, the file `docs/design/prototypes/dir-2.html`.
- **Theme**: One of Light, Dark or Auto. Auto follows the system setting and is the default.
- **Design_Doc**: The file `docs/design/DESIGN.md`.
- **Frontend_Owner**: The person who owns the screens and assets, `@tanzhongyan`.
- **Asset_Work**: Drawing or building cosmetics, animations or sound effects for the game.

## Requirements

### Requirement 1: Compare three directions

**User Story:** As the Frontend_Owner, I want three prototypes side by side, so that I choose the look by seeing it.

#### Acceptance Criteria

1. THE Prototype_Folder SHALL hold exactly three Directions, each one self-contained HTML file named `dir-1.html`, `dir-2.html` and `dir-3.html`.
2. EACH Direction SHALL show the same two screens, Home hub and Daily result, so that the comparison is like for like.
3. EACH Direction SHALL render at 375 px and 1440 px width without horizontal scrolling.
4. THE Prototype_Folder SHALL hold a `directions.md` that lists each Direction with a one-line description, and a `spec.md` that holds the shared prototype brief.
5. EACH Direction SHALL avoid Nintendo, Microsoft and Krillion names and look-alikes.

### Requirement 2: Record the choice

**User Story:** As a frontend developer, I want the chosen direction written down, so that every screen and asset follows one baseline.

#### Acceptance Criteria

1. THE Design_Doc SHALL name the Chosen_Direction and link its prototype file, and `docs/design/prototypes/direction-approved.md` SHALL record the choice.
2. THE Design_Doc SHALL state the palette, type, spacing, motion rules and sound mood of the Chosen_Direction, and SHALL link `docs/design/motion-and-strata.md` for motion and sound words and `docs/design/cosmetics.md` for cosmetic art.
3. THE Design_Doc SHALL map each palette colour to a token in `packages/shared/tokens.ts`.
4. THE Design_Doc SHALL state that text meets WCAG 2.2 AA contrast and that animation respects `prefers-reduced-motion`.
5. WHEN the Design_Doc exists, THE team SHALL treat it as the baseline for all screen and asset work.
6. THE Design_Doc SHALL define tokens for the Light and Dark themes, with the 16 drawing-palette colours identical in both.

### Requirement 3: Gate asset work

**User Story:** As the team, I want asset work to wait for the choice, so that no cosmetic or animation is redrawn later.

#### Acceptance Criteria

1. WHILE the Design_Doc does not exist, THE team SHALL start no Asset_Work.
2. WHEN a pull request adds cosmetics, animations or sound effects, THE pull request description SHALL link the Design_Doc section that the asset follows.
3. THE cosmetic catalogue seed in [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) SHALL list items by id and price only until the Design_Doc exists.
4. WHILE the Design_Doc does not exist, THE frontend tickets SHALL use the template's shadcn/ui primitives with token colours and no custom art.

### Requirement 4: Themes

**User Story:** As a player, I want Light, Dark or Auto, so that the game matches my screen and my mood.

#### Acceptance Criteria

1. THE app SHALL offer the Themes Light, Dark and Auto in the top-bar settings menu.
2. WHEN a player has made no choice, THE app SHALL use Auto, and Auto SHALL follow the system colour scheme.
3. WHILE the Theme is Dark, THE app SHALL use a crayon Halloween night look with pumpkin orange and Kiro purple `#9046FF`.
4. WHEN the Theme changes during an animation, THE app SHALL apply it at the next animation beat.
5. THE app SHALL store the chosen Theme on the device and SHALL not need an account to keep it.
6. THE docs and code SHALL use the names Light, Dark and Auto for the Themes.

## Open questions

None.
