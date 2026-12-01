import { z } from "zod";
import { drawingSchema } from "../drawing";
import { dateSchema, themeIdSchema, timestampSchema, userIdSchema } from "../ids";
import { uuidSchema } from "./common";
import { ROUNDS_PER_RUN } from "./daily";
import {
  MAX_SLOTS,
  referenceImageSchema,
  referenceImageUploadSchema,
  requestDescriptionSchema,
  requestPrizesSchema,
  requestStatusSchema,
} from "./requests";

export const ADMIN_ROLES = ["staff", "super_admin"] as const;
export const adminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRoleSchema>;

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
  "payment.reconcile",
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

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

export const reportQueueSchema = z.array(
  z.strictObject({
    adId: uuidSchema,
    reports: z.number().int().min(0),
    state: z.enum(["pending", "approved", "rejected", "hidden"]),
    strokes: drawingSchema,
  }),
);

export const themeFailRatesInputSchema = z.strictObject({ from: dateSchema, to: dateSchema });
export const themeFailRatesSchema = z.array(
  z.strictObject({
    themeId: themeIdSchema,
    rounds: z.number().int().min(0),
    failRate: z.number().min(0).max(1),
  }),
);

/** Widest schedule view: 30 days back to 90 days ahead. */
export const SCHEDULE_RANGE_MAX_DAYS = 121;
const DAY_MS = 86_400_000;

export const adminScheduleInputSchema = z
  .strictObject({ from: dateSchema, to: dateSchema })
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
export const cursorSchema = z.string().min(1).max(200);
/** A cursor page of admin rows. `nextCursor` is null on the last page. */
export const pageSchema = <Row extends z.ZodType>(row: Row) =>
  z.strictObject({ items: z.array(row), nextCursor: cursorSchema.nullable() });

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

export type RequestRow = z.infer<typeof requestRowSchema>;
export type RequestDetail = z.infer<typeof requestDetailSchema>;
export type AdminWhoami = z.infer<typeof adminWhoamiSchema>;
export type SeedCampaignInput = z.infer<typeof seedCampaignInputSchema>;
export type ReportQueue = z.infer<typeof reportQueueSchema>;
