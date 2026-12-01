# Requirements Document

## Introduction

OddSketch does not detect ad blockers and never gates play. The billboard serves pinned Doodle Request drawings as first-party content. When a billboard slot produces no impression, the page shows a house card that links to the sponsor page, with a polite "support us" line. Supporters get an exclusive cosmetic from the sponsor page.

No detection library, bait element or third-party script is used.

Every Billboard_Slot renders through the shared `AdSlot` of [app-shell-and-comfort](../app-shell-and-comfort/requirements.md) (Requirement 7), which owns the slot names, the fixed sizes and the Board_Card. This spec owns the impression, house card and no-gating rules that `AdSlot` follows.

Related specs: [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md) (sponsor page and cosmetics), [feature-flags](../feature-flags/requirements.md) (`sponsor_page`), [ad-bounties](../ad-bounties/requirements.md) (Doodle Requests and the billboard; the spec folder keeps its id).

## Glossary

- **Billboard_Slot**: One place on a page where a pinned player drawing is shown, rendered by the shared `AdSlot` under one Slot_Name.
- **Slot_Name**: The registry name of a Billboard_Slot, such as `home-billboard`, `daily-side`, `daily-bottom` or `daily-summary`. Each name has a fixed width and height.
- **Impression**: A first-party record that a Billboard_Slot was visible for 1 second.
- **Missing_Impression**: A Billboard_Slot that produced no Impression by the rule in Requirement 2.
- **House_Card**: A card that promotes the sponsor page and takes the place of a pinned drawing.
- **Support_Nudge**: The one-line "support us" text on a House_Card.
- **Board_Card**: The card that points to open Doodle Requests. It fills a Billboard_Slot that cannot show the House_Card.

## Requirements

### Requirement 1: First-party billboard

**User Story:** As the owner, I want billboard drawings that filter lists have little to match, so that most players see them without any workaround.

#### Acceptance Criteria

1. THE billboard SHALL serve every billboard drawing and Request reference picture from the app's own domain or its own storage bucket domain.
2. THE billboard SHALL use neutral element names and class names, and none SHALL contain `ad`, `ads`, `banner` or `sponsor` as a word.
3. THE billboard SHALL load no third-party advertising or tracking script.
4. THE server SHALL count each Impression on a first-party procedure, one per drawing, slot and page view.

### Requirement 2: Impression check

**User Story:** As the owner, I want to know when a slot did not show, so that the space is used for the sponsor page instead of staying blank.

#### Acceptance Criteria

1. WHEN a Billboard_Slot is at least half visible for 1 second, THE client SHALL send one Impression to the server.
2. WHEN the drawing image fires an error event, or the Billboard_Slot has zero rendered size, or no Impression is accepted within 10 seconds after the slot mounts in view, THE client SHALL mark the slot a Missing_Impression.
3. WHEN a Billboard_Slot is a Missing_Impression, THE client SHALL replace it with a House_Card in the same box.
4. WHEN no pinned drawing exists for a Billboard_Slot, THE client SHALL show a House_Card in the same box.
5. THE client SHALL not name, store or send the reason for a Missing_Impression, and SHALL not label the player as using an ad blocker.
6. THE client SHALL send aggregate counts `impression` and `house_card_shown` through the analytics taxonomy in `packages/shared/analytics.ts`, each with the Slot_Name and no user identifier beyond the existing anonymous id.
7. THE Billboard_Slot SHALL keep the width and height of its Slot_Name in every state, so that a drawing, a House_Card or a Board_Card never shifts the layout.

### Requirement 3: House card and nudge

**User Story:** As a player, I want a friendly message that never blocks me, so that I can keep playing.

#### Acceptance Criteria

1. THE House_Card SHALL show the Support_Nudge, one sentence saying that the billboard keeps OddSketch free and that supporters get an exclusive cosmetic. The sentence and the link label SHALL NOT use the words ad, ads, advert, sponsor, brand or bounty (decision S58); they say "support" and "supporters".
2. WHILE `sponsor_page` is on, THE House_Card SHALL link to `/sponsor`.
3. WHILE `sponsor_page` is off, THE House_Card SHALL show the Support_Nudge as plain text with no link.
4. THE House_Card SHALL be dismissible with a "Hide for a week" button, and WHEN dismissed, THE client SHALL not show a House_Card on that device for 7 days.
5. THE client SHALL show at most one House_Card per page.
6. WHILE a page already shows its House_Card, or the House_Card is dismissed, THE client SHALL fill any other Billboard_Slot that needs a fallback with the Board_Card.
7. THE House_Card and the Board_Card SHALL be keyboard reachable, have an accessible name and pass the axe check.
8. THE House_Card SHALL not use red or warning styling and SHALL not use the words "blocker" or "disable".

### Requirement 4: Play is never gated

**User Story:** As a first-time player, I want to reach my first dig result no matter what extension I use, so that the game stays fair.

#### Acceptance Criteria

1. THE daily game, the rooms and the first dig result SHALL work with the Billboard_Slot hidden, empty or failing.
2. THE client SHALL put no overlay, delay or disabled control in front of a game screen because of a Missing_Impression.
3. THE e2e tests SHALL run the daily round and a room join with the billboard requests blocked and SHALL pass.

## Open questions

1. How long should dismissal last? Recommended default: 7 days.
2. Should the House_Card also fill an empty billboard on the first visit? Recommended default: yes, as in Requirement 2.4.
