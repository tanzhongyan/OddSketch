# Design: sponsor-and-cosmetics (contract view)

This file links [requirements.md](requirements.md) to the shapes the frontend already uses. It adds no new rule. Product facts (names, prices, rarities) are in `docs/design/cosmetics.md`.

## Routes

| Route             | Level     | Limit | Input (contract)                       | Output (contract)           | Requirements |
| ----------------- | --------- | ----- | -------------------------------------- | --------------------------- | ------------ |
| `points.balance`  | protected | read  | none                                   | `pointsBalanceSchema`       | 2, 4         |
| `cosmetics.list`  | protected | read  | none                                   | `cosmeticsListOutputSchema` | 1, 3         |
| `cosmetics.buy`   | linked    | shop  | `{ cosmeticId, idempotencyKey: uuid }` | `{ balance, item }`         | 2            |
| `cosmetics.equip` | protected | write | `{ cosmeticId }`                       | `{ equipped }`              | 3            |
| `profile.me`      | protected | read  | none                                   | `profileSchema`             | 3.2, 7       |

`cosmetics.buy` replaces the platform's `points.spend` (K2). The `shop` limit class is 20 an hour per user (R2.6). Errors: `insufficient_points`, `sold_out`, `already_owned`, `link_required`, see "Error codes" in `fe-be-contract/design.md`.

## Rules the router keeps

- `cosmetics.list` returns the whole catalogue (the seasonal items only in season, R1.9), the caller's inventory rows and the balance. Sponsor exclusives and Request rewards have `pricePoints: null`.
- Every new player has four `starter` inventory rows, equipped. `equippedSchema` therefore always has all four kinds.
- A repeated `idempotencyKey` returns the first result and charges once (R2.7). Store the key with the ledger row `ref_key`.
- `cosmetics.equip` accepts only a non-revoked inventory row of the caller (R3.1) and replaces the equipped item of that kind.
- Revoke and suspend happen in the payment entitlement hook, not in a browser route.

## Frontend

App routes `/shop` and `/profile` (K3). The shop screen reads `cosmetics.list`; a guest sees the catalogue and a link prompt on buy. Frontend plan: `.kiro/specs/platform/tasks-frontend.md` and `docs/design/cosmetics.md`.
