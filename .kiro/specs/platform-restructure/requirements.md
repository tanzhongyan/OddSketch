# Requirements Document

## Introduction

This file is an index of the specs for the platform. Each topic has its own small spec in its own folder. Read the linked spec for the topic you work on and nothing else. Agents build from the linked specs, not from this file.

Owner key: BE is Weishen (`@weishenl`; backend, schema, routers, payments). FE is Zhong Yan (`@tanzhongyan`; Worker, Durable Objects and all room work, screens, canvas, CNN worker, stories), as decision A20 sets. The primary owner writes the spec's `tasks.md`; the other side writes `tasks-frontend.md` or reviews contract changes (see [fe-be-contract](../fe-be-contract/requirements.md)).

| Spec                                                                      | Primary owner | Other side                          | Scope                                                                                                |
| ------------------------------------------------------------------------- | ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [repo-cleanup](../repo-cleanup/requirements.md)                           | BE            | FE: README wording                  | Dev-only compose, product-only README, removal of `docs/dependencies.md`, no Docker production stack |
| [fe-be-contract](../fe-be-contract/requirements.md)                       | Both          | none                                | Shared contract package, CODEOWNERS, protocol versioning, checkpoints                                |
| [room-settings-and-rules](../room-settings-and-rules/requirements.md)     | FE            | BE: match result storage            | Host settings, hearts, fuse, match end                                                               |
| [room-realtime-do](../room-realtime-do/requirements.md)                   | FE            | BE: match result and void routes    | Worker, Room and Lobby Durable Objects, message rates                                                |
| [recognition-and-confirm](../recognition-and-confirm/requirements.md)     | FE            | BE: server validity                 | In-browser CNN, top-1 live guess, confirm step, fixed prompt data and tiers                          |
| [payments-provider-port](../payments-provider-port/requirements.md)       | BE            | FE: checkout redirect screens       | Provider-neutral payments, Stripe and Adyen adapters                                                 |
| [feature-flags](../feature-flags/requirements.md)                         | BE            | FE: reads flags from server props   | Kill switches in Vercel Global Config                                                                |
| [sponsor-and-cosmetics](../sponsor-and-cosmetics/requirements.md)         | BE            | FE: shop and sponsor screens        | Points, cosmetics shop, sponsor tiers                                                                |
| [adblock-monetisation](../adblock-monetisation/requirements.md)           | FE            | BE: impression procedure            | First-party billboard, house card, never gating play                                                 |
| [admin-access](../admin-access/requirements.md)                           | BE            | none                                | Allowlist, TOTP, plain 404                                                                           |
| [admin-console](../admin-console/requirements.md)                         | FE            | BE: admin routers                   | Staff screens, including Theme fail rates                                                            |
| [frontend-design-direction](../frontend-design-direction/requirements.md) | FE            | BE: none                            | Crayon World direction, themes and design rules for every screen                                     |
| [shop-and-profile](../shop-and-profile/requirements.md)                   | FE            | BE: cosmetics and profile routes    | Shop and profile screens, shared RedeemDialog for every points spend                                 |
| [power-ups](../power-ups/requirements.md)                                 | BE            | FE: power-up buttons and Peek panel | Power-up list, prices, held stock, daily limit, room proof, Dug with help mark                       |
| [app-shell-and-comfort](../app-shell-and-comfort/requirements.md)         | FE            | BE: guest merge                     | Header sign-in, feedback and rating ask, shared AdSlot, home page and village                        |

Decisions are recorded as S rows in `docs/product/decisions.md`. Unresolved items live in the "Open questions" list of the spec they affect. The technical architecture is in `docs/product/tech-stack.md`. The build order is in `.kiro/specs/TRACKER.md`.

## Glossary

- **Index**: This document. It holds the table above and no requirements of its own.
- **Linked_Spec**: A spec listed in the table.

## Requirements

### Requirement 1: Keep this file an index

**User Story:** As an agent, I want a short map of the specs, so that I load only the spec I need.

#### Acceptance Criteria

1. THE Index SHALL list every Linked_Spec with its primary owner, the other side's part and its scope.
2. WHEN a new spec is added for the restructure, THE author SHALL add a row to the Index in the same change.
3. THE Index SHALL carry no requirement text, design or open question other than this requirement.
4. IF an item in the Index and a Linked_Spec disagree, THEN THE Linked_Spec SHALL win.
