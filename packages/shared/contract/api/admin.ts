import { z } from "zod";
import { drawingSchema } from "../drawing";
import {
  cosmeticIdSchema,
  dateSchema,
  labelSchema,
  roomCodeSchema,
  themeIdSchema,
  timestampSchema,
  userIdSchema,
} from "../ids";
import { powerUpIdSchema } from "../power-ups";
import { lobbyCardSchema } from "../room-state";
import { uuidSchema } from "./common";
import {
  cosmeticKindSchema,
  cosmeticRaritySchema,
  cosmeticSchema,
  INVENTORY_SOURCES,
} from "./cosmetics";
import { ROUNDS_PER_RUN, roundSchema } from "./daily";
import { FEEDBACK_KINDS } from "./feedback";
import { FLAG_NAMES, type FlagName } from "./flags";
import { PARTNER_NOTE_MAX, partnerApplicationSchema, partnerStatusSchema } from "./partners";
import {
  MAX_SLOTS,
  referenceImageSchema,
  referenceImageUploadSchema,
  requestDescriptionSchema,
  requestPrizesSchema,
  requestStatusSchema,
} from "./requests";
import { sponsorTierIdSchema } from "./sponsor";

export const ADMIN_ROLES = ["staff", "super_admin"] as const;
export const adminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRoleSchema>;

/** Largest single manual points adjustment (positive or negative). */
export const ADMIN_POINTS_ADJUST_MAX = 5000;
/** Uploaded shop item art limits, checked from file bytes. */
export const ITEM_ART_MAX_BYTES = 128 * 1024;
export const ITEM_ART_MAX_SIDE_PX = 512;
export const ITEM_ART_MAX_BASE64_CHARS = Math.ceil((ITEM_ART_MAX_BYTES * 4) / 3) + 4;
/** Maximum rows returned by any cursor-paged console list. */
export const ADMIN_PAGE_SIZE = 50;
/** Maximum span in days of a console Date_Range filter. */
export const DATE_RANGE_MAX_DAYS = 90;

/**
 * The gate probe. A Listed_User below AAL2 or past the 8-hour admin session gets `verify`;
 * an admin gets `ready` with the role; everyone else gets NOT_FOUND, the same as an unknown route.
 */
export const adminWhoamiSchema = z.discriminatedUnion("step", [
  z.strictObject({ step: z.literal("verify") }),
  z.strictObject({ step: z.literal("ready"), role: adminRoleSchema }),
]);

/** Every action an `admin_audit` row may name. */
export const ADMIN_ACTIONS = [
  "access.denied",
  "staff.grant",
  "staff.revoke",
  "staff.reset_factor",
  "daily.override",
  "daily.clear_override",
  "request.create",
  "request.update",
  "request.advance",
  "entry.approve",
  "entry.reject",
  "entry.hide",
  "entry.restore",
  "room.close",
  "room.kick",
  "item.create",
  "item.update",
  "item.retire",
  "item.grant",
  "item.art_upload",
  "power_up.update",
  "user.view",
  "user.adjust_points",
  "user.ban",
  "user.unban",
  "feedback.mark",
  "partner.update",
  "payment.reconcile",
  "flag.set",
] as const;
export const adminActionSchema = z.enum(ADMIN_ACTIONS);
export type AdminAction = z.infer<typeof adminActionSchema>;

export const AUDIT_RESULTS = ["ok", "denied", "error"] as const;
export const auditResultSchema = z.enum(AUDIT_RESULTS);

/** Required free-text note (10 to 200 characters) stored in Admin_Audit detail. */
export const adminReasonSchema = z.string().trim().min(10).max(200);

const DAY_MS = 86_400_000;
const dateRangeFields = { from: dateSchema, to: dateSchema };

const withDateRange = <S extends z.ZodType<{ from: string; to: string }>>(schema: S) =>
  schema
    .refine((range) => range.to >= range.from, {
      message: "The end date is before the start date",
      path: ["to"],
    })
    .refine(
      (range) => (Date.parse(range.to) - Date.parse(range.from)) / DAY_MS <= DATE_RANGE_MAX_DAYS,
      { message: `At most ${DATE_RANGE_MAX_DAYS} days apart`, path: ["to"] },
    );

const makeDateRangeSchema = () => withDateRange(z.strictObject(dateRangeFields));
export const dateRangeSchema = makeDateRangeSchema();

export const cursorSchema = z.string().min(1).max(200);
/** A cursor page of admin rows. `nextCursor` is null on the last page. */
export const pageSchema = <Row extends z.ZodType>(row: Row) =>
  z.strictObject({ items: z.array(row), nextCursor: cursorSchema.nullable() });

// ── Staff ────────────────────────────────────────────────────────────────────

const staffTargetSchema = z.strictObject({ userId: userIdSchema });
export const grantStaffInputSchema = staffTargetSchema;
export const revokeStaffInputSchema = staffTargetSchema;
export const resetStaffFactorInputSchema = staffTargetSchema;

/** One `admin_allowlist` row. */
export const staffRowSchema = z.strictObject({
  userId: userIdSchema,
  grantedBy: userIdSchema,
  grantedAt: timestampSchema,
});
export type StaffRow = z.infer<typeof staffRowSchema>;

/** Super-admins come from env; staff from the allowlist. */
export const staffListSchema = z.strictObject({
  superAdmins: z.array(userIdSchema),
  staff: z.array(staffRowSchema),
});

// ── Requests & Moderation ────────────────────────────────────────────────────

export const adminAdInputSchema = z.strictObject({ adId: uuidSchema });

export const advanceCampaignInputSchema = z.strictObject({
  campaignId: uuidSchema,
  expectedStatus: requestStatusSchema.optional(),
});
export const advanceCampaignOutputSchema = z.strictObject({
  campaignId: uuidSchema,
  status: requestStatusSchema,
});

const seedCampaignFields = z.strictObject({
  description: requestDescriptionSchema,
  /** Null for a team-made Request. Then `link` must be null. */
  requesterName: z.string().trim().min(1).max(60).nullable(),
  link: z.url({ protocol: /^https$/ }).nullable(),
  prizes: requestPrizesSchema,
  referenceImage: referenceImageUploadSchema.nullable(),
  startsAt: timestampSchema,
  endsAt: timestampSchema,
  votingEndsAt: timestampSchema,
  slots: z.number().int().min(1).max(MAX_SLOTS),
});
type SeedCampaignFields = z.infer<typeof seedCampaignFields>;

const withSeedRules = <S extends z.ZodType<SeedCampaignFields>>(schema: S) =>
  schema
    .refine((data) => data.requesterName !== null || data.link === null, {
      message: "A Request with no requester name has no link",
      path: ["link"],
    })
    .refine((data) => Date.parse(data.endsAt) > Date.parse(data.startsAt), {
      message: "endsAt must be after startsAt",
      path: ["endsAt"],
    })
    .refine((data) => Date.parse(data.votingEndsAt) > Date.parse(data.endsAt), {
      message: "votingEndsAt must be after endsAt",
      path: ["votingEndsAt"],
    })
    .refine((data) => data.prizes.places.length <= data.slots, {
      message: "No more prize places than slots",
      path: ["prizes", "places"],
    });

export const seedCampaignInputSchema = withSeedRules(seedCampaignFields);
/** Replaces every field of a `draft` Request; the server answers CONFLICT for any other status. */
export const updateDraftInputSchema = withSeedRules(
  seedCampaignFields.extend({ campaignId: uuidSchema }),
);
export const seedCampaignOutputSchema = z.strictObject({ campaignId: uuidSchema });

export const adminReviewReportsInputSchema = z
  .strictObject({ cursor: cursorSchema.optional() })
  .optional();

export const queueItemSchema = z.strictObject({
  adId: uuidSchema,
  campaignId: uuidSchema,
  reports: z.number().int().min(0),
  latestReportAt: timestampSchema.nullable(),
  state: z.enum(["pending", "approved", "rejected", "hidden"]),
  strokes: drawingSchema,
});
export const reportQueueSchema = pageSchema(queueItemSchema);
export type QueueItem = z.infer<typeof queueItemSchema>;
export type ReportQueue = z.infer<typeof reportQueueSchema>;

export const adminRequestsListInputSchema = z.strictObject({
  status: requestStatusSchema.optional(),
  cursor: cursorSchema.optional(),
});

/** One Request in the admin list, drafts included. */
export const requestRowSchema = z.strictObject({
  campaignId: uuidSchema,
  status: requestStatusSchema,
  description: requestDescriptionSchema,
  requesterName: z.string().min(1).max(60).nullable(),
  link: z.url({ protocol: /^https$/ }).nullable(),
  referenceImage: referenceImageSchema.nullable(),
  prizes: requestPrizesSchema,
  startsAt: timestampSchema,
  endsAt: timestampSchema,
  votingEndsAt: timestampSchema,
  slots: z.number().int().min(1).max(MAX_SLOTS),
  entryCount: z.number().int().min(0),
  reportCount: z.number().int().min(0),
});
export const adminRequestsListOutputSchema = pageSchema(requestRowSchema);

export const adminRequestsGetInputSchema = z.strictObject({ campaignId: uuidSchema });
/** A Request with its entries. `rank` is the conservative rank once voting has started, else null. */
export const requestDetailSchema = z.strictObject({
  request: requestRowSchema,
  entries: z.array(
    z.strictObject({
      adId: uuidSchema,
      artistHandle: z.string().min(1).max(40),
      state: z.enum(["pending", "approved", "rejected", "hidden"]),
      reports: z.number().int().min(0),
      rank: z.number().int().min(1).nullable(),
      strokes: drawingSchema,
    }),
  ),
});

// ── Daily Schedule & Themes ──────────────────────────────────────────────────

export const themeFailRatesInputSchema = makeDateRangeSchema();
export const themeFailRatesSchema = z.array(
  z.strictObject({
    themeId: themeIdSchema,
    rounds: z.number().int().min(0),
    failRounds: z.number().int().min(0),
    failRate: z.number().min(0).max(1),
    timeoutShare: z.number().min(0).max(1),
    classes: z.array(
      z.strictObject({
        label: labelSchema,
        confirmed: z.number().int().min(0),
      }),
    ),
  }),
);

/** Widest schedule view: 30 days back to 90 days ahead. */
export const SCHEDULE_RANGE_MAX_DAYS = 121;

export const adminScheduleInputSchema = z
  .strictObject(dateRangeFields)
  .refine((range) => range.to >= range.from, {
    message: "The end date is before the start date",
    path: ["to"],
  })
  .refine(
    (range) => (Date.parse(range.to) - Date.parse(range.from)) / DAY_MS < SCHEDULE_RANGE_MAX_DAYS,
    { message: `At most ${SCHEDULE_RANGE_MAX_DAYS} days`, path: ["to"] },
  );

const dayThemesSchema = z
  .array(themeIdSchema)
  .length(ROUNDS_PER_RUN)
  .refine((ids) => new Set(ids).size === ids.length, { message: "Themes must differ" });

/** One date of the Daily schedule as the console shows it. */
export const scheduleDaySchema = z.strictObject({
  date: dateSchema,
  /** The 7 themes in round order. */
  themeIds: dayThemesSchema,
  source: z.enum(["rotation", "override"]),
  /** True once any round of the date is stored; such a date cannot be overridden. */
  played: z.boolean(),
  /** Who set the override and when, from the audit log. Absent for the rotation. */
  override: z.strictObject({ by: userIdSchema, at: timestampSchema }).optional(),
});
export const adminScheduleOutputSchema = z.array(scheduleDaySchema);

export const adminDailyOverrideInputSchema = z.strictObject({
  date: dateSchema,
  themeIds: dayThemesSchema,
});
export const adminDailyClearOverrideInputSchema = z.strictObject({ date: dateSchema });

export type ScheduleDay = z.infer<typeof scheduleDaySchema>;

// ── Rooms ────────────────────────────────────────────────────────────────────

export const adminRoomsListOutputSchema = z.array(lobbyCardSchema);
export const adminRoomGetInputSchema = z.strictObject({ code: roomCodeSchema });
export const adminRoomCloseInputSchema = z.strictObject({
  code: roomCodeSchema,
  reason: adminReasonSchema,
});
export const adminRoomKickInputSchema = z.strictObject({
  code: roomCodeSchema,
  userId: userIdSchema,
  reason: adminReasonSchema,
});

// ── Shop Items & Power-ups ───────────────────────────────────────────────────

export const ITEM_STATES = ["on_sale", "sold_out", "ended", "retired", "not_for_sale"] as const;
export const itemStateSchema = z.enum(ITEM_STATES);
export type ItemState = z.infer<typeof itemStateSchema>;

export const itemInputSchema = cosmeticSchema;
export type ItemInput = z.infer<typeof itemInputSchema>;

export const adminItemSchema = z.strictObject({
  id: cosmeticIdSchema,
  kind: cosmeticKindSchema,
  name: z.string().min(1).max(40),
  description: z.string().max(80),
  image: cosmeticSchema.shape.image,
  rarity: cosmeticRaritySchema,
  obtain: cosmeticSchema.shape.obtain,
  pricePoints: z.number().int().min(1).nullable(),
  sponsorTier: z.string().nullable(),
  stock: z.number().int().min(0).nullable(),
  endsAt: dateSchema.nullable(),
  grantsPowerUp: powerUpIdSchema.nullable(),
  unitsSold: z.number().int().min(0),
  state: itemStateSchema,
  retiredAt: timestampSchema.nullable(),
});
export type AdminItem = z.infer<typeof adminItemSchema>;

export const adminCatalogListInputSchema = z
  .strictObject({
    kind: cosmeticKindSchema.optional(),
    rarity: cosmeticRaritySchema.optional(),
    state: itemStateSchema.optional(),
    q: z.string().trim().max(80).optional(),
    cursor: cursorSchema.optional(),
  })
  .optional();
export const adminCatalogListOutputSchema = pageSchema(adminItemSchema);

export const adminCatalogRetireInputSchema = z.strictObject({
  id: cosmeticIdSchema,
  reason: adminReasonSchema,
});

export const adminCatalogUploadArtInputSchema = z.strictObject({
  base64: z.string().min(1).max(ITEM_ART_MAX_BASE64_CHARS),
  alt: z.string().trim().min(1).max(140),
});
export const adminCatalogUploadArtOutputSchema = z.strictObject({
  artId: uuidSchema,
  url: z.string().min(1),
  width: z.number().int().min(1).max(ITEM_ART_MAX_SIDE_PX),
  height: z.number().int().min(1).max(ITEM_ART_MAX_SIDE_PX),
});

export const adminPowerUpsListInputSchema = makeDateRangeSchema();
export const adminPowerUpSchema = z.strictObject({
  id: powerUpIdSchema,
  name: z.string().min(1),
  effect: z.string().min(1),
  pricePoints: z.number().int().min(1).max(10_000),
  enabled: z.boolean(),
  bought: z.number().int().min(0),
  used: z.number().int().min(0),
});
export type AdminPowerUp = z.infer<typeof adminPowerUpSchema>;
export const adminPowerUpsListOutputSchema = z.array(adminPowerUpSchema);

export const adminPowerUpUpdateInputSchema = z.strictObject({
  id: powerUpIdSchema,
  pricePoints: z.number().int().min(1).max(10_000),
  enabled: z.boolean(),
});

// ── Orders (shared between Users and Owner Payments) ─────────────────────────

export const ORDER_STATUSES = [
  "pending",
  "paid",
  "failed",
  "expired",
  "refunded",
  "partially_refunded",
  "disputed",
] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);
export type OrderStatus = z.infer<typeof orderStatusSchema>;

// ── Users ────────────────────────────────────────────────────────────────────

export const USER_SECTIONS = [
  "ledger",
  "daily",
  "matches",
  "entries",
  "inventory",
  "orders",
  "feedback",
  "bans",
] as const;
export const userSectionNameSchema = z.enum(USER_SECTIONS);
export type UserSectionName = z.infer<typeof userSectionNameSchema>;

export const userRowSchema = z.strictObject({
  id: userIdSchema,
  handle: z.string().min(1).max(40),
  linked: z.boolean(),
  provider: z.string().nullable(),
  createdAt: timestampSchema,
  banned: z.boolean(),
});
export type UserRow = z.infer<typeof userRowSchema>;

export const adminUsersLookupInputSchema = z.strictObject({
  q: z.string().trim().max(80).optional(),
  cursor: cursorSchema.optional(),
});
export const adminUsersLookupOutputSchema = pageSchema(userRowSchema);

export const userLedgerRowSchema = z.strictObject({
  id: z.number().int(),
  delta: z.number().int(),
  reason: z.string(),
  refKey: z.string().nullable(),
  createdAt: timestampSchema,
});
export const userDailyRowSchema = z.strictObject({
  date: dateSchema,
  roundsPlayed: z.number().int().min(1),
  totalMetres: z.number().int().min(0),
});
export const userMatchRowSchema = z.strictObject({
  matchId: z.string(),
  roomCode: roomCodeSchema,
  endedAt: timestampSchema,
  placement: z.number().int().min(1),
  points: z.number().int().min(0),
  won: z.boolean(),
});
export const userEntryRowSchema = z.strictObject({
  adId: uuidSchema,
  campaignId: uuidSchema,
  state: z.enum(["pending", "approved", "rejected", "hidden"]),
  pinned: z.boolean(),
  place: z.number().int().min(1).nullable(),
  createdAt: timestampSchema,
});
export const userInventoryRowSchema = z.strictObject({
  cosmeticId: cosmeticIdSchema,
  source: z.enum(INVENTORY_SOURCES),
  revokedAt: timestampSchema.nullable(),
  suspendedAt: timestampSchema.nullable(),
  createdAt: timestampSchema,
});
export const userOrderRowSchema = z.strictObject({
  orderId: uuidSchema,
  tier: z.string(),
  status: orderStatusSchema,
  amountMinor: z.number().int().min(0),
  currency: z.string().regex(/^[A-Z]{3}$/),
  createdAt: timestampSchema,
});
export const userFeedbackRowSchema = z.strictObject({
  id: z.number().int(),
  kind: z.enum(FEEDBACK_KINDS),
  score: z.number().int().nullable(),
  body: z.string(),
  page: z.string(),
  createdAt: timestampSchema,
  handledAt: timestampSchema.nullable(),
});
export const userBanRowSchema = z.strictObject({
  id: z.number().int(),
  reason: z.string(),
  bannedBy: userIdSchema,
  bannedAt: timestampSchema,
  liftedBy: userIdSchema.nullable(),
  liftedAt: timestampSchema.nullable(),
  liftReason: z.string().nullable(),
});

export const userSectionRowSchema = z.union([
  userLedgerRowSchema,
  userDailyRowSchema,
  userMatchRowSchema,
  userEntryRowSchema,
  userInventoryRowSchema,
  userOrderRowSchema,
  userFeedbackRowSchema,
  userBanRowSchema,
]);
export type UserSectionRow = z.infer<typeof userSectionRowSchema>;

export const userSummarySchema = z.strictObject({
  user: userRowSchema,
  balance: z.number().int(),
  voteCount: z.number().int().min(0),
  role: adminRoleSchema.nullable(),
  sections: z.strictObject({
    ledger: pageSchema(userLedgerRowSchema),
    daily: pageSchema(userDailyRowSchema),
    matches: pageSchema(userMatchRowSchema),
    entries: pageSchema(userEntryRowSchema),
    inventory: pageSchema(userInventoryRowSchema),
    orders: pageSchema(userOrderRowSchema),
    feedback: pageSchema(userFeedbackRowSchema),
    bans: pageSchema(userBanRowSchema),
  }),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

export const adminUsersGetInputSchema = z.strictObject({ userId: userIdSchema });
export const adminUsersSectionInputSchema = z.strictObject({
  userId: userIdSchema,
  section: userSectionNameSchema,
  cursor: cursorSchema.optional(),
});
export const adminUsersSectionOutputSchema = pageSchema(userSectionRowSchema);

export const adminUsersAdjustPointsInputSchema = z.strictObject({
  userId: userIdSchema,
  delta: z
    .number()
    .int()
    .min(-ADMIN_POINTS_ADJUST_MAX)
    .max(ADMIN_POINTS_ADJUST_MAX)
    .refine((n) => n !== 0, "Adjustment must be non-zero"),
  reason: adminReasonSchema,
  idempotencyKey: uuidSchema,
});
export const adminUsersAdjustPointsOutputSchema = z.strictObject({
  balance: z.number().int().min(0),
  ledgerId: z.number().int(),
  auditId: z.number().int(),
});

export const adminUsersBanInputSchema = z.strictObject({
  userId: userIdSchema,
  reason: adminReasonSchema,
});
export const adminUsersUnbanInputSchema = z.strictObject({
  userId: userIdSchema,
  reason: adminReasonSchema,
});
export const adminUsersBanOutputSchema = z.strictObject({ banned: z.boolean() });

// ── Feedback ─────────────────────────────────────────────────────────────────

export const adminFeedbackListInputSchema = withDateRange(
  z.strictObject({
    ...dateRangeFields,
    kind: z.enum(FEEDBACK_KINDS).optional(),
    page: z.string().trim().max(512).optional(),
    handled: z.boolean().optional(),
    q: z.string().trim().max(200).optional(),
    cursor: cursorSchema.optional(),
  }),
);
export const adminFeedbackRowSchema = z.strictObject({
  id: z.number().int(),
  ownerId: z.string(),
  senderHandle: z.string().nullable(),
  senderLinked: z.boolean(),
  kind: z.enum(FEEDBACK_KINDS),
  score: z.number().int().nullable(),
  body: z.string(),
  page: z.string(),
  createdAt: timestampSchema,
  handledAt: timestampSchema.nullable(),
  handledBy: userIdSchema.nullable(),
});
export type AdminFeedbackRow = z.infer<typeof adminFeedbackRowSchema>;
export const adminFeedbackListOutputSchema = pageSchema(adminFeedbackRowSchema);

export const adminFeedbackCountsInputSchema = makeDateRangeSchema();
export const adminFeedbackCountsOutputSchema = z.strictObject({
  byDay: z.array(z.strictObject({ date: dateSchema, count: z.number().int().min(0) })),
  byPage: z.array(z.strictObject({ page: z.string(), count: z.number().int().min(0) })),
});

export const adminFeedbackMarkInputSchema = z.strictObject({
  id: z.number().int().min(1),
  handled: z.boolean(),
});

// ── Partner applications ─────────────────────────────────────────────────────

export const adminPartnersListInputSchema = z.strictObject({
  status: partnerStatusSchema.optional(),
  q: z.string().trim().max(200).optional(),
  cursor: cursorSchema.optional(),
});
export const adminPartnersListOutputSchema = z.strictObject({
  items: z.array(partnerApplicationSchema),
  nextCursor: cursorSchema.nullable(),
  /** Applications still `new`, whatever the filter. */
  newCount: z.number().int().min(0),
});

/** Changes the status, the private note, or both. A blank note clears it. */
export const adminPartnersUpdateInputSchema = z
  .strictObject({
    id: uuidSchema,
    status: partnerStatusSchema.optional(),
    note: z.string().trim().max(PARTNER_NOTE_MAX).optional(),
  })
  .refine((input) => input.status !== undefined || input.note !== undefined, {
    message: "Change the status or the note",
  });

// ── Analytics & Revenue ──────────────────────────────────────────────────────

export const adminAnalyticsOverviewInputSchema = makeDateRangeSchema();
export const adminAnalyticsOverviewDaySchema = z.strictObject({
  date: dateSchema,
  dailyDiggers: z.number().int().min(0).nullable(),
  firstTimePlayers: z.number().int().min(0).nullable(),
  activationRate: z.number().min(0).max(1).nullable(),
  shareRate: z.number().min(0).nullable(),
  roomMatchesFinished: z.number().int().min(0).nullable(),
  requestVotesCast: z.number().int().min(0).nullable(),
});
export const adminAnalyticsOverviewOutputSchema = z.array(adminAnalyticsOverviewDaySchema);

export const adminAnalyticsTopLabelsInputSchema = z.strictObject({
  date: dateSchema,
  round: roundSchema,
});
export const adminAnalyticsTopLabelsOutputSchema = z
  .array(z.strictObject({ label: labelSchema, count: z.number().int().min(1) }))
  .max(20);

export const adminAnalyticsAdsInputSchema = makeDateRangeSchema();
export const adminAnalyticsAdSlotDaySchema = z.strictObject({
  date: dateSchema,
  slot: z.string().min(1).max(64),
  impressions: z.number().int().min(0).nullable(),
  houseCards: z.number().int().min(0).nullable(),
  houseCardRate: z.number().min(0).max(1).nullable(),
});
export const adminAnalyticsAdsOutputSchema = z.array(adminAnalyticsAdSlotDaySchema);

export const adminAnalyticsRevenueInputSchema = makeDateRangeSchema();
export const adminAnalyticsRevenueRowSchema = z.strictObject({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  tier: sponsorTierIdSchema,
  currency: z.string().regex(/^[A-Z]{3}$/),
  paidCount: z.number().int().min(0),
  paidMinor: z.number().int().min(0),
  refundedCount: z.number().int().min(0),
  refundedMinor: z.number().int().min(0),
  disputedCount: z.number().int().min(0),
  disputedMinor: z.number().int().min(0),
  netMinor: z.number().int(),
});
export const adminAnalyticsRevenueOutputSchema = z.array(adminAnalyticsRevenueRowSchema);

// ── Owner (Super_Admin only): Audit, Payments, Flags ─────────────────────────

export const auditRowSchema = z.strictObject({
  id: z.number().int(),
  at: timestampSchema,
  actorId: userIdSchema.nullable(),
  actorRole: adminRoleSchema.nullable(),
  action: adminActionSchema,
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  detail: z.record(z.string(), z.unknown()),
  result: auditResultSchema,
  requestId: z.string(),
});
export type AuditRow = z.infer<typeof auditRowSchema>;

export const adminAuditListInputSchema = withDateRange(
  z.strictObject({
    ...dateRangeFields,
    actorId: userIdSchema.optional(),
    action: adminActionSchema.optional(),
    targetId: z.string().trim().max(128).optional(),
    result: auditResultSchema.optional(),
    id: z.number().int().min(1).optional(),
    cursor: cursorSchema.optional(),
  }),
);
export const adminAuditListOutputSchema = pageSchema(auditRowSchema);

export const orderIssueSchema = z.strictObject({
  orderId: uuidSchema,
  provider: z.string().min(1),
  playerId: userIdSchema.nullable(),
  tier: sponsorTierIdSchema.nullable(),
  amountMinor: z.number().int().min(0),
  currency: z.string().regex(/^[A-Z]{3}$/),
  storedStatus: orderStatusSchema,
  providerStatus: orderStatusSchema.nullable(),
  issue: z.enum(["status_mismatch", "stuck_pending"]),
  createdAt: timestampSchema,
});
export type OrderIssue = z.infer<typeof orderIssueSchema>;

export const adminPaymentsIssuesInputSchema = z
  .strictObject({ cursor: cursorSchema.optional() })
  .optional();
export const adminPaymentsIssuesOutputSchema = pageSchema(orderIssueSchema);

export const adminPaymentsReconcileInputSchema = z.strictObject({ orderId: uuidSchema });
export const adminPaymentsReconcileOutputSchema = z.strictObject({
  before: orderStatusSchema,
  after: orderStatusSchema,
});

export const FLAG_SOURCES = ["global_config", "env_override", "console", "default"] as const;
export const flagSourceSchema = z.enum(FLAG_SOURCES);
export const adminFlagRowSchema = z.strictObject({
  name: z.enum(FLAG_NAMES as [FlagName, ...FlagName[]]),
  value: z.boolean(),
  safeDefault: z.boolean(),
  source: flagSourceSchema,
});
export const adminFlagsListOutputSchema = z.array(adminFlagRowSchema);
export const adminFlagsSetInputSchema = z.strictObject({
  name: z.enum(FLAG_NAMES as [FlagName, ...FlagName[]]),
  value: z.boolean(),
});

export type RequestRow = z.infer<typeof requestRowSchema>;
export type RequestDetail = z.infer<typeof requestDetailSchema>;
export type AdminWhoami = z.infer<typeof adminWhoamiSchema>;
export type SeedCampaignInput = z.infer<typeof seedCampaignInputSchema>;
export type UpdateDraftInput = z.infer<typeof updateDraftInputSchema>;
