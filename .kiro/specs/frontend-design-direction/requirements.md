# Requirements Document

## Introduction

This spec fixes the order of frontend visual work. The frontend owner (`@tanzhongyan`) compares three HTML prototype directions, picks one, and records it as the baseline in a design document. Game assets (cosmetics, animations, SFX) start only after that choice. The spec adds no runtime code.

Related specs: [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) (cosmetic catalogue), [fe-be-contract](../fe-be-contract/requirements.md) (ownership), [canvas-engine](../canvas-engine/requirements.md) (palette).

## Glossary

- **Direction**: One visual style, shown as a single self-contained HTML prototype.
- **Prototype_Folder**: The folder `docs/design/prototypes/`.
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
4. THE Prototype_Folder SHALL hold a `README.md` that lists each Direction with a one-line description and the reduced-motion behaviour.
5. EACH Direction SHALL avoid Nintendo, Microsoft and Krillion names and look-alikes.

### Requirement 2: Record the choice

**User Story:** As a frontend developer, I want the chosen direction written down, so that every screen and asset follows one baseline.

#### Acceptance Criteria

1. WHEN the Frontend_Owner chooses a Direction, THE Frontend_Owner SHALL create the Design_Doc that names the chosen Direction and links its prototype file.
2. THE Design_Doc SHALL state the palette, type, spacing, motion rules and sound mood of the chosen Direction.
3. THE Design_Doc SHALL map each palette colour to a token in `packages/shared/tokens.ts`.
4. THE Design_Doc SHALL state that text meets WCAG 2.2 AA contrast and that animation respects `prefers-reduced-motion`.
5. WHEN the Design_Doc exists, THE team SHALL treat it as the baseline for all screen and asset work.

### Requirement 3: Gate asset work

**User Story:** As the team, I want asset work to wait for the choice, so that no cosmetic or animation is redrawn later.

#### Acceptance Criteria

1. WHILE the Design_Doc does not exist, THE team SHALL start no Asset_Work.
2. WHEN a pull request adds cosmetics, animations or sound effects, THE pull request description SHALL link the Design_Doc section that the asset follows.
3. THE cosmetic catalogue seed in [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) SHALL list items by id and price only until the Design_Doc exists.
4. WHILE the Design_Doc does not exist, THE frontend tickets SHALL use the template's shadcn/ui primitives with token colours and no custom art.

## Open questions

1. Where do the three existing drafts in `docs/product/design/demos/` go? Default: move them to the Prototype_Folder and delete `docs/product/design/directions.md` once the Design_Doc replaces it.
