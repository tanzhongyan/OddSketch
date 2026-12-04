import { sql } from "drizzle-orm";
import {
  check,
  customType,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const ownedTable = <TName extends string>(name: TName) =>
  pgTable(
    name,
    (d) => ({
      id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
      ownerId: d.varchar("owner_id", { length: 256 }).notNull(),
      title: d.varchar("title", { length: 200 }).notNull(),
      body: d.text("body").notNull(),
      createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
      updatedAt: d.timestamp("updated_at", { withTimezone: true }).$onUpdate(() => new Date()),
    }),
    (t) => [index(`${name}_owner_idx`).on(t.ownerId)],
  ).enableRLS();

/** Starter table kept for its schema test; no feature uses it now. */
export const examples = ownedTable("examples");

/** Received webhooks, keyed by provider event id so replays have no second effect. */
export const webhookEvents = pgTable(
  "webhook_events",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    provider: d.varchar("provider", { length: 64 }).notNull(),
    eventId: d.varchar("event_id", { length: 256 }).notNull(),
    type: d.varchar("type", { length: 256 }).notNull(),
    payload: d.jsonb("payload").notNull(),
    status: d.varchar("status", { length: 32 }).notNull().default("received"),
    /** The order the event applies to, when the provider named one. Null for events with no order. */
    orderId: d.uuid("order_id"),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("webhook_events_provider_event_uniq").on(t.provider, t.eventId),
    index("webhook_events_order_idx").on(t.orderId),
  ],
).enableRLS();

/** User feedback submitted from the in-app FeedbackDialog. */
export const feedback = pgTable(
  "feedback",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    ownerId: d.varchar("owner_id", { length: 256 }).notNull(),
    kind: d.varchar("kind", { length: 32 }).notNull(),
    score: d.integer("score"),
    body: d.text("body").notNull(),
    page: d.varchar("page", { length: 512 }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    handledAt: d.timestamp("handled_at", { withTimezone: true }),
    handledBy: d.uuid("handled_by"),
  }),
  (t) => [index("feedback_owner_idx").on(t.ownerId)],
).enableRLS();

/** A player is a Supabase user id (guest or linked). Created lazily by `ensurePlayer`. */
export const players = pgTable(
  "players",
  (d) => ({
    id: d.uuid("id").primaryKey(),
    handle: d.varchar("handle", { length: 40 }).notNull(),
    character: d.varchar("character", { length: 32 }).notNull().default("ghost"),
    linkedProvider: d.varchar("linked_provider", { length: 64 }),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    isSeed: d.boolean("is_seed").notNull().default(false),
    /** The player a merged guest's rows were moved to. Set once, then never played again. */
    mergedInto: d.uuid("merged_into"),
    mergedAt: d.timestamp("merged_at", { withTimezone: true }),
  }),
  // profile.me asks whether another live player shares the handle, ignoring case.
  (t) => [
    index("players_handle_lower_idx")
      .on(sql`lower(${t.handle})`)
      .where(sql`${t.mergedInto} is null`),
  ],
).enableRLS();

/** One prompt per UTC day for daily-dig: 7 theme ids in round order and a challenge flag. */
export const dailyPrompts = pgTable(
  "daily_prompts",
  (d) => ({
    date: d.date("date", { mode: "string" }).primaryKey(),
    themeIds: d.text("theme_ids").array().notNull(),
    challenge: d.boolean("challenge").notNull().default(false),
  }),
  (t) => [check("daily_prompts_theme_ids_length", sql`cardinality(${t.themeIds}) = 7`)],
).enableRLS();

/** One daily-dig submission per player, UTC day, and round (1 to 7). Label tallies count only valid rows. */
export const dailySubmissions = pgTable(
  "daily_submissions",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id),
    date: d.date("date", { mode: "string" }).notNull(),
    round: d.smallint("round").notNull(),
    label: d.varchar("label", { length: 128 }),
    confidence: d.numeric("confidence", { precision: 5, scale: 4, mode: "number" }).notNull(),
    valid: d.boolean("valid").notNull(),
    tier: d.smallint("tier"),
    depth: d.integer("depth").notNull(),
    strokes: d.jsonb("strokes"),
    /** The artist's equipped frame and pen when the drawing was entered; null means Doodle Box and plain. */
    frame: d.varchar("frame", { length: 64 }),
    pen: d.varchar("pen", { length: 64 }),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("daily_submissions_player_date_round_uniq").on(t.playerId, t.date, t.round),
    check("daily_submissions_round_range", sql`${t.round} between 1 and 7`),
    check("daily_submissions_tier_range", sql`${t.tier} is null or ${t.tier} between 1 and 6`),
    index("daily_submissions_date_round_label_valid_idx")
      .on(t.date, t.round, t.label)
      .where(sql`${t.valid}`),
    index("daily_submissions_date_round_idx").on(t.date, t.round),
  ],
).enableRLS();

/** A ghost-rooms room. Its code is free again once the row is expired (see retention). */
export const rooms = pgTable(
  "rooms",
  (d) => ({
    code: d.char("code", { length: 4 }).primaryKey(),
    hostId: d
      .uuid("host_id")
      .notNull()
      .references(() => players.id),
    settings: d.jsonb("settings").notNull().default({}),
    visibility: d.varchar("visibility", { length: 16 }).notNull(),
    lastActivityAt: d.timestamp("last_activity_at", { withTimezone: true }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check("rooms_code_format", sql`${t.code} ~ '^[A-Z]{4}$'`),
    check("rooms_visibility_values", sql`${t.visibility} in ('public', 'private')`),
  ],
).enableRLS();

/** Standings of a finished ghost-rooms match. `room_code` has no foreign key on purpose. */
export const matchResults = pgTable(
  "match_results",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    matchId: d.varchar("match_id", { length: 64 }).notNull().unique(),
    roomCode: d.char("room_code", { length: 4 }).notNull(),
    endedAt: d.timestamp("ended_at", { withTimezone: true }).notNull(),
    winnerId: d
      .uuid("winner_id")
      .notNull()
      .references(() => players.id),
    standings: d.jsonb("standings").notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("match_results_standings_gin").using("gin", t.standings)],
).enableRLS();

/** A Doodle Request. Status is `varchar` with a check so a new value is a one-line change. */
export const campaigns = pgTable(
  "campaigns",
  (d) => ({
    id: d.uuid("id").primaryKey().defaultRandom(),
    description: d.text("description").notNull(),
    /** Null for a team-made Request; then `link` is null too. */
    requesterName: d.varchar("requester_name", { length: 60 }),
    link: d.text("link"),
    entryPoints: d.integer("entry_points").notNull().default(50),
    startsAt: d.timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: d.timestamp("ends_at", { withTimezone: true }).notNull(),
    votingEndsAt: d.timestamp("voting_ends_at", { withTimezone: true }).notNull(),
    status: d.varchar("status", { length: 16 }).notNull().default("draft"),
    slots: d.integer("slots").notNull(),
    isSeed: d.boolean("is_seed").notNull().default(false),
  }),
  (t) => [
    check("campaigns_ends_after_start", sql`${t.endsAt} > ${t.startsAt}`),
    check("campaigns_voting_after_ends", sql`${t.votingEndsAt} > ${t.endsAt}`),
    check(
      "campaigns_status_values",
      sql`${t.status} in ('draft', 'live', 'voting', 'closed', 'pinned')`,
    ),
    check("campaigns_description_length", sql`char_length(${t.description}) between 1 and 140`),
    check(
      "campaigns_link_needs_requester",
      sql`${t.requesterName} is not null or ${t.link} is null`,
    ),
    check("campaigns_entry_points_range", sql`${t.entryPoints} between 0 and 200`),
    check("campaigns_slots_range", sql`${t.slots} between 1 and 12`),
  ],
).enableRLS();

/** The prize of one place of a Request: a catalogue cosmetic and optional points. */
export const campaignPlaces = pgTable(
  "campaign_places",
  (d) => ({
    campaignId: d
      .uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    place: d.integer("place").notNull(),
    cosmeticId: d
      .varchar("cosmetic_id", { length: 64 })
      .notNull()
      .references(() => cosmetics.id),
    points: d.integer("points"),
  }),
  (t) => [
    primaryKey({ columns: [t.campaignId, t.place] }),
    check("campaign_places_place_range", sql`${t.place} between 1 and 3`),
    check(
      "campaign_places_points_range",
      sql`${t.points} is null or ${t.points} between 1 and 500`,
    ),
  ],
).enableRLS();

const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  fromDriver: (value) => new Uint8Array(value),
  toDriver: (value) => Buffer.from(value),
});

/** A Request's reference picture. List queries never select `bytes`. */
export const campaignImages = pgTable(
  "campaign_images",
  (d) => ({
    campaignId: d
      .uuid("campaign_id")
      .primaryKey()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    contentType: d.varchar("content_type", { length: 16 }).notNull(),
    bytes: bytea("bytes").notNull(),
    altText: d.varchar("alt_text", { length: 140 }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check(
      "campaign_images_content_type_values",
      sql`${t.contentType} in ('image/png', 'image/jpeg', 'image/webp')`,
    ),
    check("campaign_images_bytes_size", sql`octet_length(${t.bytes}) between 1 and 262144`),
    check("campaign_images_alt_length", sql`char_length(${t.altText}) >= 1`),
  ],
).enableRLS();

/** One player's ad in a campaign. */
export const adEntries = pgTable(
  "ad_entries",
  (d) => ({
    id: d.uuid("id").primaryKey().defaultRandom(),
    campaignId: d
      .uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id),
    strokes: d.jsonb("strokes").notNull(),
    /** The artist's equipped frame when the entry was made; null means Doodle Box. */
    frame: d.varchar("frame", { length: 64 }),
    moderationState: d.varchar("moderation_state", { length: 16 }).notNull().default("pending"),
    /** OpenSkill rating cache for pairing; the close step replaces it with the replayed rating. */
    // ast-grep-ignore: no-float-money
    mu: d.doublePrecision("mu").notNull().default(25),
    // ast-grep-ignore: no-float-money
    sigma: d
      .doublePrecision("sigma")
      .notNull()
      .default(25 / 3),
    pinned: d.boolean("pinned").notNull().default(false),
    pinRank: d.integer("pin_rank"),
    place: d.integer("place"),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("ad_entries_campaign_player_uniq").on(t.campaignId, t.playerId),
    unique("ad_entries_id_campaign_uniq").on(t.id, t.campaignId),
    check("ad_entries_place_range", sql`${t.place} is null or ${t.place} between 1 and 3`),
    check(
      "ad_entries_moderation_values",
      sql`${t.moderationState} in ('pending', 'approved', 'rejected', 'hidden')`,
    ),
  ],
).enableRLS();

/** A report against an ad. Deleted with the ad. */
export const adReports = pgTable(
  "ad_reports",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    adId: d
      .uuid("ad_id")
      .notNull()
      .references(() => adEntries.id, { onDelete: "cascade" }),
    reporterId: d
      .uuid("reporter_id")
      .notNull()
      .references(() => players.id),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("ad_reports_ad_reporter_uniq").on(t.adId, t.reporterId)],
).enableRLS();

/** One pairwise vote between two ads of the same campaign. */
export const votes = pgTable(
  "votes",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    campaignId: d
      .uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    voterId: d
      .uuid("voter_id")
      .notNull()
      .references(() => players.id),
    adLowId: d
      .uuid("ad_low_id")
      .notNull()
      .references(() => adEntries.id, { onDelete: "cascade" }),
    adHighId: d
      .uuid("ad_high_id")
      .notNull()
      .references(() => adEntries.id, { onDelete: "cascade" }),
    winnerId: d.uuid("winner_id").notNull(),
    winnerSide: d.varchar("winner_side", { length: 5 }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("votes_voter_pair_uniq").on(t.voterId, t.adLowId, t.adHighId),
    index("votes_campaign_voter_idx").on(t.campaignId, t.voterId),
    index("votes_ad_low_idx").on(t.adLowId),
    index("votes_ad_high_idx").on(t.adHighId),
    foreignKey({
      name: "votes_ad_low_campaign_fk",
      columns: [t.adLowId, t.campaignId],
      foreignColumns: [adEntries.id, adEntries.campaignId],
    }).onDelete("cascade"),
    foreignKey({
      name: "votes_ad_high_campaign_fk",
      columns: [t.adHighId, t.campaignId],
      foreignColumns: [adEntries.id, adEntries.campaignId],
    }).onDelete("cascade"),
    check("votes_winner_side_values", sql`${t.winnerSide} in ('left', 'right')`),
    check("votes_pair_ordered", sql`${t.adLowId} < ${t.adHighId}`),
    check(
      "votes_winner_in_pair",
      sql`${t.winnerId} = ${t.adLowId} or ${t.winnerId} = ${t.adHighId}`,
    ),
  ],
).enableRLS();

/**
 * Append-only points ledger. The balance is the sum of `delta`. The database rejects
 * update and delete through a custom trigger in drizzle/0000_init.sql.
 * No foreign key to `players`, so retry-safe tests can insert under a random player id.
 */
export const pointsLedger = pgTable(
  "points_ledger",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    playerId: d.uuid("player_id").notNull(),
    delta: d.integer("delta").notNull(),
    reason: d.varchar("reason", { length: 32 }).notNull(),
    refKey: d.varchar("ref_key", { length: 128 }),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check("points_ledger_delta_nonzero", sql`${t.delta} <> 0`),
    index("points_ledger_player_reason_created_idx").on(t.playerId, t.reason, t.createdAt),
    uniqueIndex("points_ledger_player_reason_ref_uniq")
      .on(t.playerId, t.reason, t.refKey)
      .where(sql`${t.refKey} is not null`),
  ],
).enableRLS();

/**
 * The cosmetics catalogue. The checks back the contract's cosmetic rules, so a bad staff write
 * fails in the database too.
 */
export const cosmetics = pgTable(
  "cosmetics",
  (d) => ({
    id: d.varchar("id", { length: 64 }).primaryKey(),
    kind: d.varchar("kind", { length: 16 }).notNull(),
    name: d.varchar("name", { length: 40 }).notNull(),
    description: d.varchar("description", { length: 80 }).notNull(),
    image: d.varchar("image", { length: 200 }).notNull(),
    rarity: d.varchar("rarity", { length: 16 }).notNull(),
    obtain: d.varchar("obtain", { length: 16 }).notNull(),
    pricePoints: d.integer("price_points"),
    sponsorTier: d.varchar("sponsor_tier", { length: 16 }),
    stock: d.integer("stock"),
    endsAt: d.date("ends_at", { mode: "string" }),
    grantsPowerUp: d.varchar("grants_power_up", { length: 16 }),
    retiredAt: d.timestamp("retired_at", { withTimezone: true }),
  }),
  (t) => [
    check("cosmetics_kind_values", sql`${t.kind} in ('tool', 'character', 'pen', 'frame')`),
    check(
      "cosmetics_rarity_values",
      sql`${t.rarity} in ('common', 'rare', 'epic', 'limited', 'unobtainable')`,
    ),
    check(
      "cosmetics_obtain_values",
      sql`${t.obtain} in ('starter', 'points', 'sponsor', 'request', 'event')`,
    ),
    check("cosmetics_price_positive", sql`${t.pricePoints} > 0`),
    check("cosmetics_stock_nonnegative", sql`${t.stock} >= 0`),
    check(
      "cosmetics_price_when_points",
      sql`(${t.pricePoints} is not null) = (${t.obtain} = 'points')`,
    ),
    check(
      "cosmetics_stock_when_limited",
      sql`(${t.stock} is not null) = (${t.rarity} = 'limited') and (${t.endsAt} is not null) = (${t.rarity} = 'limited')`,
    ),
    check(
      "cosmetics_tier_when_sponsor",
      sql`(${t.sponsorTier} is not null) = (${t.obtain} = 'sponsor')`,
    ),
    check(
      "cosmetics_unobtainable_obtain",
      sql`(${t.rarity} = 'unobtainable') = (${t.obtain} in ('sponsor', 'request', 'event'))`,
    ),
  ],
).enableRLS();

/** Cosmetics a player owns. One row per player and cosmetic. */
export const inventory = pgTable(
  "inventory",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    cosmeticId: d
      .varchar("cosmetic_id", { length: 64 })
      .notNull()
      .references(() => cosmetics.id),
    source: d.varchar("source", { length: 16 }).notNull(),
    orderId: d.uuid("order_id"),
    revokedAt: d.timestamp("revoked_at", { withTimezone: true }),
    suspendedAt: d.timestamp("suspended_at", { withTimezone: true }),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("inventory_player_cosmetic_uniq").on(t.playerId, t.cosmeticId),
    check(
      "inventory_source_values",
      sql`${t.source} in ('starter', 'shop', 'sponsor', 'campaign', 'event')`,
    ),
  ],
).enableRLS();

/** Sponsor orders refunded or lost in a dispute. A revoked order never grants, even if `paid` arrives later. */
export const sponsorRevocations = pgTable("sponsor_revocations", (d) => ({
  orderId: d.uuid("order_id").primaryKey(),
  playerId: d.uuid("player_id").notNull(),
  createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
})).enableRLS();

/** The one equipped cosmetic per player and kind. */
export const playerEquipped = pgTable(
  "player_equipped",
  (d) => ({
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    kind: d.varchar("kind", { length: 16 }).notNull(),
    cosmeticId: d
      .varchar("cosmetic_id", { length: 64 })
      .notNull()
      .references(() => cosmetics.id),
  }),
  (t) => [
    primaryKey({ columns: [t.playerId, t.kind] }),
    check("player_equipped_kind_values", sql`${t.kind} in ('tool', 'character', 'pen', 'frame')`),
  ],
).enableRLS();

/** Staff granted by a super-admin. Super-admins come from env only, so the role is always `staff`. */
export const adminAllowlist = pgTable(
  "admin_allowlist",
  (d) => ({
    userId: d.uuid("user_id").primaryKey(),
    role: d.varchar("role", { length: 16 }).notNull().default("staff"),
    grantedBy: d.uuid("granted_by").notNull(),
    grantedAt: d.timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
    /** Last TOTP factor reset; a console cookie verified before it no longer opens the console. */
    factorResetAt: d.timestamp("factor_reset_at", { withTimezone: true }),
  }),
  (t) => [check("admin_allowlist_role_values", sql`${t.role} = 'staff'`)],
).enableRLS();

/**
 * Append-only admin audit log. A trigger in drizzle/0000_init.sql rejects
 * every update and every delete of a row younger than 365 days.
 */
export const adminAudit = pgTable(
  "admin_audit",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    at: d.timestamp("at", { withTimezone: true }).defaultNow().notNull(),
    actorId: d.uuid("actor_id"),
    actorRole: d.varchar("actor_role", { length: 16 }),
    action: d.varchar("action", { length: 40 }).notNull(),
    targetType: d.varchar("target_type", { length: 24 }),
    targetId: d.varchar("target_id", { length: 128 }),
    detail: d.jsonb("detail").notNull().default({}),
    result: d.varchar("result", { length: 8 }).notNull(),
    requestId: d.varchar("request_id", { length: 64 }).notNull(),
  }),
  (t) => [
    index("admin_audit_at_idx").on(t.at),
    index("admin_audit_actor_idx").on(t.actorId, t.at),
    check("admin_audit_result_values", sql`${t.result} in ('ok', 'denied', 'error')`),
  ],
).enableRLS();

/** Price and switch of each power-up. Ids come from the contract's POWER_UP_IDS. */
export const powerUps = pgTable(
  "power_ups",
  (d) => ({
    id: d.varchar("id", { length: 16 }).primaryKey(),
    pricePoints: d.integer("price_points").notNull(),
    enabled: d.boolean("enabled").notNull().default(true),
    updatedAt: d.timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check("power_ups_id_values", sql`${t.id} in ('peek', 'hint', 'extra_time')`),
    check("power_ups_price_nonnegative", sql`${t.pricePoints} >= 0`),
  ],
).enableRLS();

/**
 * Append-only held stock of power-ups: the sum of `delta` per player and power-up. A trigger in
 * drizzle/0000_init.sql rejects update and delete.
 */
export const powerUpLedger = pgTable(
  "power_up_ledger",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    playerId: d.uuid("player_id").notNull(),
    powerUpId: d.varchar("power_up_id", { length: 16 }).notNull(),
    delta: d.integer("delta").notNull(),
    reason: d.varchar("reason", { length: 16 }).notNull(),
    refKey: d.varchar("ref_key", { length: 128 }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check("power_up_ledger_delta_values", sql`${t.delta} in (-1, 1)`),
    check("power_up_ledger_reason_values", sql`${t.reason} in ('buy', 'use', 'refund')`),
    unique("power_up_ledger_player_reason_ref_uniq").on(t.playerId, t.reason, t.refKey),
    index("power_up_ledger_player_idx").on(t.playerId, t.powerUpId),
  ],
).enableRLS();

/** One power-up use: where it was used, how it was paid, and its proof nonce in a room. */
export const powerUpUses = pgTable(
  "power_up_uses",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    playerId: d.uuid("player_id").notNull(),
    powerUpId: d.varchar("power_up_id", { length: 16 }).notNull(),
    mode: d.varchar("mode", { length: 8 }).notNull(),
    useDay: d.date("use_day", { mode: "string" }).notNull(),
    date: d.date("date", { mode: "string" }),
    round: d.smallint("round"),
    roomCode: d.char("room_code", { length: 4 }),
    turnId: d.varchar("turn_id", { length: 64 }),
    paidWith: d.varchar("paid_with", { length: 8 }).notNull(),
    pointsCost: d.integer("points_cost").notNull().default(0),
    grantCosmeticId: d.varchar("grant_cosmetic_id", { length: 64 }),
    nonce: d.varchar("nonce", { length: 32 }).unique("power_up_uses_nonce_uniq"),
    issuedAt: d.timestamp("issued_at", { withTimezone: true }),
    idempotencyKey: d.uuid("idempotency_key").notNull(),
    voidedAt: d.timestamp("voided_at", { withTimezone: true }),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check("power_up_uses_mode_values", sql`${t.mode} in ('ranked', 'practice', 'room')`),
    check("power_up_uses_paid_with_values", sql`${t.paidWith} in ('free', 'held', 'points')`),
    check("power_up_uses_points_cost_nonnegative", sql`${t.pointsCost} >= 0`),
    check(
      "power_up_uses_ranked_fields",
      sql`(${t.mode} = 'ranked') = (${t.date} is not null and ${t.round} is not null)`,
    ),
    check(
      "power_up_uses_room_fields",
      sql`(${t.mode} = 'room') = (${t.roomCode} is not null and ${t.turnId} is not null)`,
    ),
    unique("power_up_uses_player_key_uniq").on(t.playerId, t.idempotencyKey),
    uniqueIndex("power_up_uses_ranked_round_uniq")
      .on(t.playerId, t.date, t.round)
      .where(sql`${t.mode} = 'ranked'`),
    uniqueIndex("power_up_uses_room_turn_uniq")
      .on(t.playerId, t.roomCode, t.turnId)
      .where(sql`${t.mode} = 'room'`),
    uniqueIndex("power_up_uses_free_grant_uniq")
      .on(t.playerId, t.grantCosmeticId, t.useDay)
      .where(sql`${t.paidWith} = 'free' and ${t.voidedAt} is null`),
    index("power_up_uses_player_day_idx").on(t.playerId, t.useDay),
  ],
).enableRLS();

/** Player bans recorded by staff. At most one open ban (`lifted_at is null`) per player. */
export const playerBans = pgTable(
  "player_bans",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    reason: d.text("reason").notNull(),
    bannedBy: d.uuid("banned_by").notNull(),
    bannedAt: d.timestamp("banned_at", { withTimezone: true }).defaultNow().notNull(),
    liftedBy: d.uuid("lifted_by"),
    liftedAt: d.timestamp("lifted_at", { withTimezone: true }),
    liftReason: d.text("lift_reason"),
  }),
  (t) => [
    uniqueIndex("player_bans_open_player_uniq").on(t.playerId).where(sql`${t.liftedAt} is null`),
    index("player_bans_player_idx").on(t.playerId, t.bannedAt),
  ],
).enableRLS();

/** First-party product events backing the admin Overview (`activated`, `share_copied`, `impression`, `house_card_shown`). */
export const productEvents = pgTable(
  "product_events",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    name: d.varchar("name", { length: 32 }).notNull(),
    playerId: d.uuid("player_id"),
    slot: d.varchar("slot", { length: 64 }),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("product_events_name_created_idx").on(t.name, t.createdAt),
    uniqueIndex("product_events_activated_player_uniq")
      .on(t.playerId)
      .where(sql`${t.name} = 'activated' and ${t.playerId} is not null`),
  ],
).enableRLS();

/** Staff-uploaded shop item art served from `/api/item-art/[id]` with an immutable cache. */
export const itemArt = pgTable(
  "item_art",
  (d) => ({
    id: d.uuid("id").primaryKey().defaultRandom(),
    bytes: bytea("bytes").notNull(),
    mime: d.varchar("mime", { length: 16 }).notNull(),
    width: d.integer("width").notNull(),
    height: d.integer("height").notNull(),
    sha256: d.varchar("sha256", { length: 64 }).notNull().unique(),
    uploadedBy: d.uuid("uploaded_by").notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    check("item_art_mime_values", sql`${t.mime} in ('image/png', 'image/webp')`),
    check("item_art_bytes_size", sql`octet_length(${t.bytes}) between 1 and 131072`),
    check(
      "item_art_dimensions",
      sql`${t.width} between 1 and 512 and ${t.height} between 1 and 512`,
    ),
  ],
).enableRLS();

/** A vote pair the server showed a voter. `votes.cast` accepts only an issued pair. */
export const voteIssuances = pgTable(
  "vote_issuances",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    voterId: d
      .uuid("voter_id")
      .notNull()
      .references(() => players.id, { onDelete: "cascade" }),
    campaignId: d
      .uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    leftAdId: d
      .uuid("left_ad_id")
      .notNull()
      .references(() => adEntries.id, { onDelete: "cascade" }),
    rightAdId: d
      .uuid("right_ad_id")
      .notNull()
      .references(() => adEntries.id, { onDelete: "cascade" }),
    issuedAt: d.timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [index("vote_issuances_voter_campaign_idx").on(t.voterId, t.campaignId)],
).enableRLS();

/** One counted ad view per slot, drawing, viewer and hour. The drawing id stays for per-drawing counts. */
export const adImpressions = pgTable(
  "ad_impressions",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    slotId: d.varchar("slot_id", { length: 64 }).notNull(),
    adEntryId: d
      .uuid("ad_entry_id")
      .notNull()
      .references(() => adEntries.id, { onDelete: "cascade" }),
    viewerKey: d.varchar("viewer_key", { length: 128 }).notNull(),
    hourBucket: d.timestamp("hour_bucket", { withTimezone: true }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("ad_impressions_slot_ad_viewer_hour_uniq").on(
      t.slotId,
      t.adEntryId,
      t.viewerKey,
      t.hourBucket,
    ),
    index("ad_impressions_ad_idx").on(t.adEntryId),
  ],
).enableRLS();

/** A payment checkout (payments-provider-port). Amounts are integer minor units; no card data. */
export const orders = pgTable(
  "orders",
  (d) => ({
    id: d.uuid("id").primaryKey(),
    provider: d.varchar("provider", { length: 32 }).notNull(),
    /** The provider's checkout session or payment link id. Set once the checkout exists. */
    providerRef: d.varchar("provider_ref", { length: 256 }),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id),
    productKey: d.varchar("product_key", { length: 64 }).notNull(),
    /** The sponsor item the buyer picked at checkout. Null for orders that are not sponsor orders. */
    cosmeticId: d.varchar("cosmetic_id", { length: 64 }),
    amountMinor: d.integer("amount_minor").notNull(),
    currency: d.char("currency", { length: 3 }).notNull(),
    status: d.varchar("status", { length: 24 }).notNull().default("pending"),
    /** Sum of the partial refunds applied so far, integer minor units. */
    refundedMinor: d.bigint("refunded_minor", { mode: "number" }).notNull().default(0),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: d.timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("orders_provider_ref_uniq").on(t.provider, t.providerRef),
    index("orders_player_idx").on(t.playerId),
    index("orders_status_created_idx").on(t.status, t.createdAt),
    check("orders_amount_positive", sql`${t.amountMinor} > 0`),
    check("orders_currency_format", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check(
      "orders_status_values",
      sql`${t.status} in ('pending', 'paid', 'failed', 'expired', 'refunded', 'partially_refunded', 'disputed')`,
    ),
  ],
).enableRLS();

/** One row per Order status change, written in the same transaction as the change. */
export const orderStatusAudit = pgTable(
  "order_status_audit",
  (d) => ({
    id: d.bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    orderId: d
      .uuid("order_id")
      .notNull()
      .references(() => orders.id),
    /** The provider event that caused the change. */
    eventId: d.text("event_id").notNull(),
    fromStatus: d.varchar("from_status", { length: 24 }).notNull(),
    toStatus: d.varchar("to_status", { length: 24 }).notNull(),
    at: d.timestamp("at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("order_status_audit_order_event_to_uniq").on(t.orderId, t.eventId, t.toStatus)],
).enableRLS();

/** Fixed-window counters shared by every server instance. `key` is `<class>:<ip>:<user>`. */
export const rateLimits = pgTable(
  "rate_limits",
  (d) => ({
    key: d.varchar("key", { length: 256 }).notNull(),
    windowStart: d.timestamp("window_start", { withTimezone: true }).notNull(),
    count: d.integer("count").notNull().default(0),
  }),
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
).enableRLS();

/** Brand applications from `/partner`. Public submissions; only staff read them. */
export const partnerApplications = pgTable(
  "partner_applications",
  (d) => ({
    id: d.uuid("id").primaryKey().defaultRandom(),
    brand: d.text("brand").notNull(),
    contactName: d.text("contact_name").notNull(),
    email: d.text("email").notNull(),
    website: d.text("website"),
    idea: d.text("idea").notNull(),
    timing: d.varchar("timing", { length: 16 }).notNull(),
    status: d.varchar("status", { length: 16 }).notNull().default("new"),
    adminNote: d.text("admin_note"),
    handledBy: d.uuid("handled_by"),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: d.timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    index("partner_applications_status_created_idx").on(t.status, t.createdAt.desc()),
    index("partner_applications_repeat_idx").on(sql`lower(${t.email})`, t.brand, t.createdAt),
    check("partner_applications_timing_values", sql`${t.timing} in ('asap', 'month', 'later')`),
    check(
      "partner_applications_status_values",
      sql`${t.status} in ('new', 'contacted', 'approved', 'declined', 'archived')`,
    ),
  ],
).enableRLS();

/** Flag values a Super_Admin set in the console. `FEATURE_FLAGS_OVERRIDE` still wins over them. */
export const flagSettings = pgTable("flag_settings", (d) => ({
  name: d.varchar("name", { length: 64 }).primaryKey(),
  value: d.boolean("value").notNull(),
  updatedBy: d.uuid("updated_by").notNull(),
  updatedAt: d.timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
})).enableRLS();
