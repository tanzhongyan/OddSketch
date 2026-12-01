# Design: power-ups

Requirements: [requirements.md](requirements.md). Decisions: S17, S63, S64, S68, A4, A29, A35.

## Layout of code

```text
packages/shared/contract/
  power-ups.ts              ids, modes, definitions, constants, proof claims, sign and verify
  power-ups.test.ts         proof unit tests
  power-ups.property.test.ts encode and decode round trip
  api/power-ups.ts          route input and output schemas
src/features/power-ups/
  index.ts                  pure exports; UI exports below "// UI exports"
  effects.ts                peekClassOf, hintRows, roundMsAfter
  peek-file.ts              peekFileSchema, peekUrl, fetchPeek
  server/
    router.ts               powerups.list, powerups.buy, powerups.use
    service.ts              buy, use, voidUse, freeGrantsOf, heldOf
    proof.ts                proofKey(secret), issueProof
    *.db.test.ts
  components/
    power-up-button.tsx     the round or turn button, with its state
    peek-panel.tsx          the six doodles, the class name and the credit
    depth-hint-list.tsx     the theme's classes with tiers
    use-power-up.ts         the hook that opens the RedeemDialog, redeems and applies
src/app/api/internal/powerups/void/route.ts
public/peek/<class-slug>.json
scripts/select-peek-doodles.ts
scripts/select-peek-doodles.test.ts
scripts/peek-skip.json
```

Scaffold with `make new-feature name=power-ups`. Daily-dig and ghost-rooms import the UI from `~/features/power-ups`. The confirmation is the shared `RedeemDialog` from `~/shared/components/crayon/redeem-dialog` (shop-and-profile), so this feature builds no dialog of its own. The Worker imports only the contract.

## Power-up definitions

The contract holds what the Worker and the client both need. Prices and the switch are data.

| Id           | Name       | Effect line (dialog copy)                     | Modes                        | Seed price |
| ------------ | ---------- | --------------------------------------------- | ---------------------------- | ---------- |
| `peek`       | Peek       | See how real people drew the deepest answer.  | `ranked`, `practice`, `room` | 150        |
| `hint`       | Depth hint | See how deep every answer in this theme digs. | `ranked`, `practice`, `room` | 100        |
| `extra_time` | Extra time | Get 10 more seconds this round.               | `practice`                   | 50         |

```ts
export const POWER_UP_IDS = ["peek", "hint", "extra_time"] as const;
export const POWER_UP_MODES = ["ranked", "practice", "room"] as const;
export const POWER_UP_DEFS: Record<PowerUpId, { name: string; effect: string; modes: readonly PowerUpMode[] }>;
export const POWER_UP_SEED_PRICES: Record<PowerUpId, number> = { peek: 150, hint: 100, extra_time: 50 };
export const POWER_UP_PRICE_FLOOR = TIER_METRES[6]; // 70, the Moonstone depth
export const EXTRA_TIME_MS = 10_000;
export const PEEK_DOODLES_PER_CLASS = 6;
export const POWERUP_PROOF_TTL_MS = 30_000;
export const POWERUP_PROOF_SKEW_MS = 2_000;
export const POWERUP_PROOF_MAX_CHARS = 512;
```

`POWERUP_DAILY_USES_MAX` (3) and `POWERUP_HELD_MAX` (10) live in the contract economy module (fe-be-contract), with the other economy numbers.

### Never profitable

A power-up must cost more than the most points the round or turn it saves can pay.

| Mode   | Best single credit                                                     | Cheapest allowed power-up |
| ------ | ---------------------------------------------------------------------- | ------------------------- |
| ranked | Moonstone, 70 points                                                   | Depth hint, 100           |
| room   | (100 + 200) / `ROOM_POINTS_RATE` + `ROOM_WIN_BONUS` = 55 ledger points | Depth hint, 100           |

`power-ups.property.test.ts` checks this over every class of every theme in the prompt data with the seed prices. `POWER_UP_PRICE_FLOOR` keeps it true after a staff edit: `admin.powerups.update` refuses a price at or below 70 for `peek` or `hint`.

## Routes

The fe-be-contract spec adds these to `routeContract` and the error table.

| Route           | Kind     | Level     | Limit  | Input                                          | Output                                                 |
| --------------- | -------- | --------- | ------ | ---------------------------------------------- | ------------------------------------------------------ |
| `powerups.list` | query    | protected | `read` | none                                           | `{ powerUps: PowerUpOffer[], balance, usesLeftToday }` |
| `powerups.buy`  | mutation | linked    | `shop` | `{ powerUpId, idempotencyKey: uuid }`          | `{ balance, held }`                                    |
| `powerups.use`  | mutation | linked    | `shop` | `{ powerUpId, context, idempotencyKey: uuid }` | `{ balance, held, paidWith, proof: string \| null }`   |

```ts
const powerUpOfferSchema = z.strictObject({
  id: powerUpIdSchema,
  name: z.string(),
  effect: z.string(),
  modes: z.array(z.enum(POWER_UP_MODES)),
  pricePoints: z.number().int().min(0),
  held: z.number().int().min(0),
  freeToday: z.number().int().min(0),
});
const powerUpContextSchema = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("ranked"), date: dateSchema, round: roundSchema }),
  z.strictObject({ mode: z.literal("practice") }),
  z.strictObject({ mode: z.literal("room"), roomCode: roomCodeSchema, turnId: turnIdSchema }),
]);
const powerUpsUseOutputSchema = z.strictObject({
  balance: z.number().int().min(0),
  held: z.number().int().min(0),
  paidWith: z.enum(["free", "held", "points"]),
  proof: z.string().max(POWERUP_PROOF_MAX_CHARS).nullable(),
});
```

`roundSchema` comes from `api/daily.ts`. `turnIdSchema` is the turn id of the room message union, which fe-be-contract defines.

New app error codes:

| App code               | tRPC code     | When                                                                |
| ---------------------- | ------------- | ------------------------------------------------------------------- |
| `power_up_not_allowed` | `BAD_REQUEST` | the power-up is disabled or not allowed in the mode                 |
| `power_up_limit`       | `CONFLICT`    | a use already exists for this ranked round or room turn (A29)       |
| `power_up_daily_limit` | `CONFLICT`    | the player has `POWERUP_DAILY_USES_MAX` Daily_Uses today (A35)      |
| `held_limit`           | `CONFLICT`    | `powerups.buy` when Held_Stock is already `POWERUP_HELD_MAX` (A35)  |
| `round_closed`         | `CONFLICT`    | a ranked use names another date or a round the player has submitted |

`insufficient_points` and `link_required` gain `powerups.buy` and `powerups.use` in their "when" text.

## Tables

```text
power_ups
  id              varchar(16) primary key        one of POWER_UP_IDS
  price_points    integer not null check >= 0
  enabled         boolean not null default true
  updated_at      timestamptz not null

power_up_ledger                                   append-only, trigger like points_ledger
  id              bigint identity
  player_id       uuid not null
  power_up_id     varchar(16) not null
  delta           integer not null check (delta in (-1, 1))
  reason          varchar(16) not null            buy | use | refund
  ref_key         varchar(128) not null           idempotency key or nonce
  created_at      timestamptz not null
  unique (player_id, reason, ref_key)

power_up_uses
  id              bigint identity
  player_id       uuid not null
  power_up_id     varchar(16) not null
  mode            varchar(8) not null             ranked | practice | room
  use_day         date not null                   UTC day of the use
  date            date null                       ranked only
  round           smallint null                   ranked only
  room_code       char(4) null                    room only
  turn_id         varchar(64) null                room only
  paid_with       varchar(8) not null             free | held | points
  points_cost     integer not null default 0
  grant_cosmetic_id varchar(64) null              free only
  nonce           varchar(32) null unique         room only
  issued_at       timestamptz null                room only, proof issue time
  idempotency_key uuid not null
  voided_at       timestamptz null
  created_at      timestamptz not null
  unique (player_id, idempotency_key)
  unique (player_id, date, round) where mode = 'ranked'
  unique (player_id, room_code, turn_id) where mode = 'room'
  unique (player_id, grant_cosmetic_id, use_day) where paid_with = 'free' and voided_at is null
```

All three tables have RLS on and no public policy. The append-only trigger is a custom Drizzle migration, as for `points_ledger`. Points rows use the platform `points_ledger` with the new reasons `powerup_purchase` and `powerup_refund`; the ref key is the idempotency key for a purchase and the nonce for a refund.

## Use flow

`use(tx, { playerId, powerUpId, context, idempotencyKey, now })` in one transaction:

1. Lock the `players` row `for update`, the same lock `spendPoints` takes.
2. Return the stored result when a Use_Record with this idempotency key exists. For a room use, re-sign the stored claims, which gives the same token.
3. Read the `power_ups` row. Refuse `power_up_not_allowed` when it is disabled or the mode is not in its definition.
4. Count Daily_Uses: Use_Records of the player with `use_day` today and `voided_at is null`. Refuse `power_up_daily_limit` at `POWERUP_DAILY_USES_MAX`. The player row lock makes the count safe under concurrent calls.
5. Ranked: refuse `round_closed` when `date` is not the UTC date of `now` or a `daily_submissions` row exists for the round. The partial unique index raises `power_up_limit`.
6. Room: the partial unique index on room code and turn id raises `power_up_limit`.
7. Pay: the first unused Free_Grant from `freeGrantsOf`, else Held_Stock above 0 (`-1` row, reason `use`), else `spendPoints` with reason `powerup_purchase`. Refuse `insufficient_points` when none pays.
8. Insert the Use_Record. Room: draw a 16-byte nonce, store it and `issued_at`, and sign the proof.

`freeGrantsOf(tx, playerId, day)` lists owned inventory rows whose cosmetic has `grants_power_up` set and that are neither revoked nor suspended. It removes those with a free, not voided Use_Record of that `use_day`. No row is written for a grant.

`buy` locks the player row, checks the idempotency key on `power_up_ledger (player, 'buy', key)`, refuses `held_limit` when `heldOf` is `POWERUP_HELD_MAX`, calls `spendPoints`, then appends the `+1` row. A refund appends its `+1` row with no cap check, so a refunded unit is never lost.

## Daily flow

```text
pick power-up -> onOpen()           daily-dig pauses the round clock
RedeemDialog: name, effect, cost (points | free today | held)
  cancel / Escape -> onCancel()     the clock resumes from where it paused
  Redeem -> powerups.use({ mode: ranked | practice, ... })
     ok    -> close with "Redeemed <name>"
              onApplied(roundMsAfter(id))   the clock restarts at 30 s, or 40 s for extra_time
              show PeekPanel or DepthHintList
     error -> dialog stays open with the message, the clock stays paused
```

`useDailyPowerUp` exposes `onOpen`, `onCancel` and `onApplied(roundMs)` callbacks. The daily-dig round reducer names its own events and maps these callbacks to them. `roundMsAfter("extra_time")` is `ROUND_MS + EXTRA_TIME_MS`; every other id gives `ROUND_MS`.

## Room flow

```text
Holder picks power-up     RedeemDialog opens; the fuse keeps running
Redeem -> powerups.use({ mode: "room", roomCode, turnId })  -> proof
send { type: "power_up", turnId, proof }
Room DO: verify (below)
  accept -> reset fuse to the turn's full length, store nonce
            broadcast { type: "power_up_applied", turnId, playerId, powerUpId, fuseMs, seq }
            Holder shows the effect; every client shows "<handle> used <name>"
  reject -> send { type: "power_up_rejected", turnId, reason } to the Holder
            reason not malformed, bad_signature or replayed
              -> POST /api/internal/powerups/void { nonce, reason }
fuse pops while the dialog is open -> close the dialog, call nothing
```

The message names go into the contract room union through fe-be-contract. room-realtime-do implements the Durable Object side and the retries of the void call.

## Purchase_Proof

```text
claims = { sub, room, turn, pu, iat, exp, nonce }    exp = iat + POWERUP_PROOF_TTL_MS
body   = base64url(JSON of claims, keys in this order)
mac    = HMAC-SHA256(POWERUP_PROOF_SECRET, "oddsketch.powerup." + body)
token  = body + "." + base64url(mac)
```

- `sub` is the Supabase user id, `room` the 4-letter code, `turn` the turn id, `pu` the power-up id, `iat` and `exp` epoch milliseconds, `nonce` 16 random bytes in base64url.
- The prefix keeps a proof from matching any other HMAC made with the secret.
- The contract exports `encodeClaims`, `decodeProof`, `signProof(claims, key)` and `verifyProof(token, { key, now })`. `key` is `{ sign(data): Promise<Uint8Array>; verify(data, mac): Promise<boolean> }`. The app and the Worker each build it from Web Crypto with `importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"])`. `crypto.subtle.verify` compares in constant time.
- `verifyProof` checks, in order: length cap, two parts, claims schema, signature, `iat <= now + POWERUP_PROOF_SKEW_MS`, `exp - iat === POWERUP_PROOF_TTL_MS`, `now < exp`. It returns `{ ok: true, claims }` or `{ ok: false, reason }`.
- The Room Durable Object then checks `sub` against the socket's verified user, `room`, `turn`, Holder, `pu` allowed in `room`, the per-turn limit and the nonce set.

| Reject reason    | Who finds it | Void call |
| ---------------- | ------------ | --------- |
| `malformed`      | verifyProof  | no        |
| `bad_signature`  | verifyProof  | no        |
| `expired`        | verifyProof  | yes       |
| `wrong_player`   | Room DO      | yes       |
| `wrong_room`     | Room DO      | yes       |
| `wrong_turn`     | Room DO      | yes       |
| `not_holder`     | Room DO      | yes       |
| `not_allowed`    | Room DO      | yes       |
| `power_up_limit` | Room DO      | yes       |
| `replayed`       | Room DO      | no        |

`malformed` covers the length cap, the two parts, the claims schema, an `iat` ahead of the skew and an `exp - iat` other than the TTL. The three reasons without a void call refund nothing. A `malformed` or `bad_signature` proof is not a proof the app issued unchanged, and a `replayed` nonce was already applied.

## Void route

`POST /api/internal/powerups/void`, server-only, the same shape as the match result route of room-realtime-do.

1. Verify `authorization: Bearer <WORKER_SECRET>` in constant time; answer 401 otherwise.
2. Parse `{ nonce, reason }` with `parseJsonBody` and `powerUpVoidBodySchema`.
3. In one transaction: set `voided_at` on the Use_Record `where nonce = $1 and voided_at is null`. When no row changes, answer `{ refunded: false }`.
4. Refund by `paid_with`: `points` appends `+points_cost` with reason `powerup_refund` and ref key the nonce; `held` appends a `+1` Power_Up_Ledger row with reason `refund`; `free` needs nothing, since the voided row no longer counts.
5. Answer `{ refunded: true }`. A repeat finds `voided_at` set and refunds nothing.

## Effects

```ts
/** The highest-tier class that is not a tombstone. Ties go to the earlier class in the theme. */
peekClassOf(classes: readonly { label: string; tier: Tier }[], tombstones?: ReadonlySet<string>): string | null;
/** Every class with its tier name and metres, deepest first, tombstones marked. */
hintRows(classes, tombstones?): { label: string; tierName: string; metres: number; used: boolean }[];
roundMsAfter(id: PowerUpId): number;
```

Tiers come from the committed prompt data in the contract (daily-dig `prompt-themes.md`). The client already holds them (daily-dig open question O6), so the effects need no server call.

## Peek files

One file per class, fetched only when a peek is used and cached by the browser.

```json
{
  "class": "cat",
  "doodles": [{ "key": "5891796615823360", "strokes": [[[12, 40, 88], [20, 18, 30]]] }]
}
```

- Coordinates are integers 0 to 255, from the Quick, Draw! simplified files: aligned to the top left, scaled to 255, resampled at 1 px, then simplified with Ramer–Douglas–Peucker at epsilon 2.
- `peekFileSchema` parses the fetch. A file that fails to parse counts as a failed fetch.
- `PeekPanel` draws each doodle on a 96 px canvas with the 16 px-on-256 line weight of the CNN input (S26), in the ink colour, so the look matches the game.
- The slug is the class name in lower case with spaces as hyphens.
- The panel credit reads "Doodles from Quick, Draw! by Google, CC BY 4.0" with links to `https://quickdraw.withgoogle.com/data` and `https://creativecommons.org/licenses/by/4.0/`.

Layout: beside the canvas from 700 px; on phones a horizontal strip of six thumbnails above the canvas that scrolls sideways, so the canvas stays clear.

## Selection script

`bun scripts/select-peek-doodles.ts [--class <name>]` runs offline on a team machine. The app never imports it.

1. Read every class used by any theme from the contract prompt data.
2. For each class, stream `https://storage.googleapis.com/quickdraw_dataset/full/simplified/<class>.ndjson` and stop after 5 000 lines.
3. Keep drawings with `recognized: true`, 2 to 24 strokes, at most 600 points, and both bounding-box sides at least 64.
4. Drop keys listed in `scripts/peek-skip.json`.
5. Pick 6 with a pseudo-random generator seeded by the class name, so a rerun gives the same picks.
6. Write `public/peek/<slug>.json` and fail when a file passes 16 KB.
7. Write a contact sheet HTML to the system temp folder and print its path.

Review: the team opens the contact sheet and adds any doodle with text, a symbol or anything rude to `peek-skip.json`, then reruns that class. The pure picker `pickPeekDoodles(lines, className, skip)` is exported and unit tested. The script uses Bun's `fetch` and streams, so it adds no dependency. About 328 files of 3 to 6 KB each come to under 2 MB in `public/`.

## Dug with help data

daily-dig adds to its schemas, and fe-be-contract updates the contract:

- `dailySummarySchema`: `assisted: boolean`; each round gains `powerUp: powerUpIdSchema.nullable()`.
- `dailyHistorySchema` rows: `assisted: boolean`.

The daily service reads `power_up_uses` where `mode = 'ranked'` for the player and date, and `voided_at is null`. daily-dig decides where the mark shows.

## Shared UI

| Component       | Props                                                                   | States                                                                                                             |
| --------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `PowerUpButton` | `offers`, `used`, `isLinked`, `usesLeftToday`, `disabled`, `onPick(id)` | ready, used ("Used"), guest ("Link your account to use power-ups"), none left ("No power-ups left today"), loading |
| `PeekPanel`     | `className`, `status`, `file`, `onRetry`, `onClose`                     | loading, ready, error with Retry                                                                                   |
| `DepthHintList` | `rows`, `onClose`                                                       | ready                                                                                                              |

`PowerUpButton` opens a small menu of the offers allowed in the mode, each with its name and how it pays. Picking one opens the shared `RedeemDialog` through `usePowerUp`. The hook maps the offer to the dialog's `cost`: `{ kind: "free" }` when `freeToday > 0`, else `{ kind: "held", held }` when `held > 0`, else `{ kind: "points", price }`, the same order the server pays in. It makes one idempotency key per open and reuses it on retry, as the shop does. In a room it asks for the `sheet` placement, so the dialog sits below the Fuse_Balloon on phones. Touch targets are 44 px. Every state is text, never colour alone.

## Environment

| Variable               | Side                                   | Rule                                                            |
| ---------------------- | -------------------------------------- | --------------------------------------------------------------- |
| `POWERUP_PROOF_SECRET` | server-only in the app; Worker binding | at least 32 characters, validated in `src/shared/config/env.js` |

The platform spec lists it in the env matrix per environment.

## Tests

| Layer    | File                                         | What                                                                                                                                   |
| -------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Unit     | `packages/shared/contract/power-ups.test.ts` | expired, changed field, wrong secret, over length cap, skewed `iat`                                                                    |
| Property | `power-ups.property.test.ts`                 | encode then decode returns the claims; any one-byte change fails the verify; never profitable over the prompt data                     |
| Unit     | `src/features/power-ups/effects.test.ts`     | `peekClassOf` ties and tombstones, `hintRows` order, `roundMsAfter`                                                                    |
| DB       | `server/service.db.test.ts`                  | payment order, per-round and daily limits, `held_limit`, `round_closed`, idempotent buy and use, no negative balance under concurrency |
| DB       | `server/void.db.test.ts`                     | refund once per nonce, nothing for an unknown nonce, refund by payment kind                                                            |
| DB       | `server/router.db.test.ts`                   | tenant isolation, `link_required` for a guest                                                                                          |
| Unit     | `scripts/select-peek-doodles.test.ts`        | filters, skip list, same picks on rerun                                                                                                |

The Durable Object's replay and binding tests live in room-realtime-do.
