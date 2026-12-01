import { sql } from "drizzle-orm";
import { check, index, pgTable, unique, uniqueIndex } from "drizzle-orm/pg-core";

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

/** Template example slice for `make new-feature`. Derived features add their own tables. */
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
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("webhook_events_provider_event_uniq").on(t.provider, t.eventId)],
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
  }),
  (t) => [index("feedback_owner_idx").on(t.ownerId)],
).enableRLS();

/** A player is a Supabase user id (guest or linked). Created lazily by `ensurePlayer`. */
export const players = pgTable("players", (d) => ({
  id: d.uuid("id").primaryKey(),
  handle: d.varchar("handle", { length: 40 }).notNull(),
  character: d.varchar("character", { length: 32 }).notNull().default("ghost"),
  linkedProvider: d.varchar("linked_provider", { length: 64 }),
  createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  isSeed: d.boolean("is_seed").notNull().default(false),
})).enableRLS();

/** One prompt per UTC day for daily-dig. */
export const dailyPrompts = pgTable("daily_prompts", (d) => ({
  date: d.date("date", { mode: "string" }).primaryKey(),
  themeId: d.varchar("theme_id", { length: 64 }).notNull(),
  prompt: d.text("prompt").notNull(),
  challenge: d.boolean("challenge").notNull().default(false),
  classes: d.text("classes").array().notNull(),
})).enableRLS();

/** One daily-dig submission per player and UTC day. Label tallies count only valid rows. */
export const dailySubmissions = pgTable(
  "daily_submissions",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id),
    date: d.date("date", { mode: "string" }).notNull(),
    label: d.varchar("label", { length: 128 }),
    confidence: d.numeric("confidence", { precision: 5, scale: 4, mode: "number" }).notNull(),
    valid: d.boolean("valid").notNull(),
    depth: d.integer("depth").notNull(),
    stratum: d.text("stratum").notNull(),
    strokes: d.jsonb("strokes"),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("daily_submissions_player_date_uniq").on(t.playerId, t.date),
    index("daily_submissions_date_label_valid_idx").on(t.date, t.label).where(sql`${t.valid}`),
    index("daily_submissions_label_valid_idx").on(t.label).where(sql`${t.valid}`),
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
export const matchResults = pgTable("match_results", (d) => ({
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
})).enableRLS();

/** An ad-bounties campaign. Status is `varchar` with a check so a new value is a one-line change. */
export const campaigns = pgTable(
  "campaigns",
  (d) => ({
    id: d.uuid("id").primaryKey().defaultRandom(),
    brand: d.varchar("brand", { length: 120 }).notNull(),
    brief: d.text("brief").notNull(),
    link: d.text("link").notNull(),
    prize: d.text("prize").notNull(),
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
    moderationState: d.varchar("moderation_state", { length: 16 }).notNull().default("pending"),
    elo: d.integer("elo").notNull().default(1000),
    pinned: d.boolean("pinned").notNull().default(false),
    pinRank: d.integer("pin_rank"),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("ad_entries_campaign_player_uniq").on(t.campaignId, t.playerId),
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
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [
    unique("votes_voter_pair_uniq").on(t.voterId, t.adLowId, t.adHighId),
    check("votes_pair_ordered", sql`${t.adLowId} < ${t.adHighId}`),
    check(
      "votes_winner_in_pair",
      sql`${t.winnerId} = ${t.adLowId} or ${t.winnerId} = ${t.adHighId}`,
    ),
  ],
).enableRLS();

/**
 * Append-only points ledger. The balance is the sum of `delta`. The database rejects
 * update and delete through a custom trigger in drizzle/0002_points_ledger_append_only.sql.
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
    uniqueIndex("points_ledger_player_reason_ref_uniq")
      .on(t.playerId, t.reason, t.refKey)
      .where(sql`${t.refKey} is not null`),
  ],
).enableRLS();

/** Items a player owns. One row per player and item. */
export const inventory = pgTable(
  "inventory",
  (d) => ({
    id: d.integer().primaryKey().generatedByDefaultAsIdentity(),
    playerId: d
      .uuid("player_id")
      .notNull()
      .references(() => players.id),
    item: d.varchar("item", { length: 64 }).notNull(),
    createdAt: d.timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [unique("inventory_player_item_uniq").on(t.playerId, t.item)],
).enableRLS();

/** Staff granted by a super-admin. Super-admins come from env only, so the role is always `staff`. */
export const adminAllowlist = pgTable(
  "admin_allowlist",
  (d) => ({
    userId: d.uuid("user_id").primaryKey(),
    role: d.varchar("role", { length: 16 }).notNull().default("staff"),
    grantedBy: d.uuid("granted_by").notNull(),
    grantedAt: d.timestamp("granted_at", { withTimezone: true }).defaultNow().notNull(),
  }),
  (t) => [check("admin_allowlist_role_values", sql`${t.role} = 'staff'`)],
).enableRLS();

/**
 * Append-only admin audit log. A trigger in drizzle/0005_admin_audit_append_only.sql rejects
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
