import { type ZodType, z } from "zod";
import { mergeGuestInputSchema, mergeGuestOutputSchema } from "./account";
import {
  adminAdInputSchema,
  adminDailyClearOverrideInputSchema,
  adminDailyOverrideInputSchema,
  adminRequestsGetInputSchema,
  adminRequestsListInputSchema,
  adminRequestsListOutputSchema,
  adminScheduleInputSchema,
  adminScheduleOutputSchema,
  adminWhoamiSchema,
  advanceCampaignInputSchema,
  advanceCampaignOutputSchema,
  grantStaffInputSchema,
  reportQueueSchema,
  requestDetailSchema,
  resetStaffFactorInputSchema,
  revokeStaffInputSchema,
  scheduleDaySchema,
  seedCampaignInputSchema,
  seedCampaignOutputSchema,
  staffListSchema,
  staffRowSchema,
  themeFailRatesInputSchema,
  themeFailRatesSchema,
  updateDraftInputSchema,
} from "./admin";
import { okSchema } from "./common";
import {
  cosmeticsBuyInputSchema,
  cosmeticsBuyOutputSchema,
  cosmeticsEquipInputSchema,
  cosmeticsEquipOutputSchema,
  cosmeticsListOutputSchema,
} from "./cosmetics";
import {
  dailyDistributionInputSchema,
  dailyDistributionSchema,
  dailyHistoryInputSchema,
  dailyHistorySchema,
  dailyResultSchema,
  dailySubmitInputSchema,
  dailySummaryInputSchema,
  dailySummarySchema,
  dailyTodaySchema,
} from "./daily";
import { feedbackItemSchema, feedbackSubmitResultSchema, submitFeedbackSchema } from "./feedback";
import { flagsSchema } from "./flags";
import { pointsBalanceSchema } from "./points";
import {
  powerUpsBuyInputSchema,
  powerUpsBuyOutputSchema,
  powerUpsListOutputSchema,
  powerUpsUseInputSchema,
  powerUpsUseOutputSchema,
} from "./power-ups";
import { profileSchema } from "./profile";
import {
  adsListInputSchema,
  adsListOutputSchema,
  adsReportInputSchema,
  adsSubmitInputSchema,
  adsSubmitOutputSchema,
  duelSchema,
  votesCastInputSchema,
  votesDuelInputSchema,
} from "./requests";
import {
  roomsCreateInputSchema,
  roomsCreateOutputSchema,
  roomsLookupInputSchema,
  roomsLookupOutputSchema,
} from "./rooms";
import {
  sponsorCheckoutInputSchema,
  sponsorCheckoutOutputSchema,
  sponsorTiersOutputSchema,
} from "./sponsor";

/**
 * Who may call: `public` any request, `protected` a session (a guest is enough), `linked` a linked account,
 * `admin` Staff or Super_Admin at AAL2, `superAdmin` Super_Admin at AAL2, `gate` a Listed_User at any step (`admin.whoami` only).
 */
export type RouteLevel = "public" | "protected" | "linked" | "admin" | "superAdmin" | "gate";
/** Rate-limit class of `src/server/api/rate-limit.ts`. `shop` is 20 an hour, `admin` 60 a minute, per user. */
export type LimitClass =
  | "read"
  | "write"
  | "dailySubmit"
  | "roomCreate"
  | "adSubmit"
  | "vote"
  | "shop"
  | "admin";

export type RouteSpec = {
  kind: "query" | "mutation";
  level: RouteLevel;
  limit: LimitClass;
  input: ZodType;
  output: ZodType;
};

const none = z.undefined();

/**
 * Every browser-facing procedure, keyed by its tRPC path. Routers call
 * `.input(routeContract[path].input).output(routeContract[path].output)` with these objects.
 * The template's `example.*` procedures are not part of the contract.
 */
export const routeContract = {
  "daily.today": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: none,
    output: dailyTodaySchema,
  },
  "daily.submit": {
    kind: "mutation",
    level: "protected",
    limit: "dailySubmit",
    input: dailySubmitInputSchema,
    output: dailyResultSchema,
  },
  "daily.distribution": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: dailyDistributionInputSchema,
    output: dailyDistributionSchema,
  },
  "daily.summary": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: dailySummaryInputSchema,
    output: dailySummarySchema,
  },
  "daily.history": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: dailyHistoryInputSchema,
    output: dailyHistorySchema,
  },
  "rooms.create": {
    kind: "mutation",
    level: "protected",
    limit: "roomCreate",
    input: roomsCreateInputSchema,
    output: roomsCreateOutputSchema,
  },
  "rooms.lookup": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: roomsLookupInputSchema,
    output: roomsLookupOutputSchema,
  },
  "ads.list": {
    kind: "query",
    level: "public",
    limit: "read",
    input: adsListInputSchema,
    output: adsListOutputSchema,
  },
  "ads.submit": {
    kind: "mutation",
    level: "linked",
    limit: "adSubmit",
    input: adsSubmitInputSchema,
    output: adsSubmitOutputSchema,
  },
  "ads.report": {
    kind: "mutation",
    level: "linked",
    limit: "write",
    input: adsReportInputSchema,
    output: okSchema,
  },
  "votes.duel": {
    kind: "query",
    level: "linked",
    limit: "read",
    input: votesDuelInputSchema,
    output: duelSchema,
  },
  "votes.cast": {
    kind: "mutation",
    level: "linked",
    limit: "vote",
    input: votesCastInputSchema,
    output: okSchema,
  },
  "points.balance": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: none,
    output: pointsBalanceSchema,
  },
  "cosmetics.list": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: none,
    output: cosmeticsListOutputSchema,
  },
  "cosmetics.buy": {
    kind: "mutation",
    level: "linked",
    limit: "shop",
    input: cosmeticsBuyInputSchema,
    output: cosmeticsBuyOutputSchema,
  },
  "cosmetics.equip": {
    kind: "mutation",
    level: "protected",
    limit: "write",
    input: cosmeticsEquipInputSchema,
    output: cosmeticsEquipOutputSchema,
  },
  "profile.me": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: none,
    output: profileSchema,
  },
  "powerups.list": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: none,
    output: powerUpsListOutputSchema,
  },
  "powerups.buy": {
    kind: "mutation",
    level: "linked",
    limit: "shop",
    input: powerUpsBuyInputSchema,
    output: powerUpsBuyOutputSchema,
  },
  "powerups.use": {
    kind: "mutation",
    level: "linked",
    limit: "shop",
    input: powerUpsUseInputSchema,
    output: powerUpsUseOutputSchema,
  },
  "sponsor.tiers": {
    kind: "query",
    level: "public",
    limit: "read",
    input: none,
    output: sponsorTiersOutputSchema,
  },
  "sponsor.checkout": {
    kind: "mutation",
    level: "linked",
    limit: "shop",
    input: sponsorCheckoutInputSchema,
    output: sponsorCheckoutOutputSchema,
  },
  "flags.get": {
    kind: "query",
    level: "public",
    limit: "read",
    input: none,
    output: flagsSchema,
  },
  "account.mergeGuest": {
    kind: "mutation",
    level: "linked",
    limit: "write",
    input: mergeGuestInputSchema,
    output: mergeGuestOutputSchema,
  },
  "admin.whoami": {
    kind: "query",
    level: "gate",
    limit: "admin",
    input: none,
    output: adminWhoamiSchema,
  },
  "admin.hideAd": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: adminAdInputSchema,
    output: okSchema,
  },
  "admin.approveAd": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: adminAdInputSchema,
    output: okSchema,
  },
  "admin.rejectAd": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: adminAdInputSchema,
    output: okSchema,
  },
  "admin.reviewReports": {
    kind: "query",
    level: "admin",
    limit: "admin",
    input: none,
    output: reportQueueSchema,
  },
  "admin.seedCampaign": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: seedCampaignInputSchema,
    output: seedCampaignOutputSchema,
  },
  "admin.requests.list": {
    kind: "query",
    level: "admin",
    limit: "admin",
    input: adminRequestsListInputSchema,
    output: adminRequestsListOutputSchema,
  },
  "admin.requests.get": {
    kind: "query",
    level: "admin",
    limit: "admin",
    input: adminRequestsGetInputSchema,
    output: requestDetailSchema,
  },
  "admin.requests.updateDraft": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: updateDraftInputSchema,
    output: seedCampaignOutputSchema,
  },
  "admin.advanceCampaign": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: advanceCampaignInputSchema,
    output: advanceCampaignOutputSchema,
  },
  "admin.daily.schedule": {
    kind: "query",
    level: "admin",
    limit: "admin",
    input: adminScheduleInputSchema,
    output: adminScheduleOutputSchema,
  },
  "admin.daily.override": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: adminDailyOverrideInputSchema,
    output: scheduleDaySchema,
  },
  "admin.daily.clearOverride": {
    kind: "mutation",
    level: "admin",
    limit: "admin",
    input: adminDailyClearOverrideInputSchema,
    output: scheduleDaySchema,
  },
  "admin.staff.list": {
    kind: "query",
    level: "superAdmin",
    limit: "admin",
    input: none,
    output: staffListSchema,
  },
  "admin.staff.grant": {
    kind: "mutation",
    level: "superAdmin",
    limit: "admin",
    input: grantStaffInputSchema,
    output: staffRowSchema,
  },
  "admin.staff.revoke": {
    kind: "mutation",
    level: "superAdmin",
    limit: "admin",
    input: revokeStaffInputSchema,
    output: okSchema,
  },
  "admin.staff.resetFactor": {
    kind: "mutation",
    level: "superAdmin",
    limit: "admin",
    input: resetStaffFactorInputSchema,
    output: okSchema,
  },
  "admin.themeFailRates": {
    kind: "query",
    level: "admin",
    limit: "admin",
    input: themeFailRatesInputSchema,
    output: themeFailRatesSchema,
  },
  "feedback.submit": {
    kind: "mutation",
    level: "protected",
    limit: "write",
    input: submitFeedbackSchema,
    output: feedbackSubmitResultSchema,
  },
  "feedback.listMine": {
    kind: "query",
    level: "protected",
    limit: "read",
    input: none,
    output: z.array(feedbackItemSchema),
  },
} as const satisfies Record<string, RouteSpec>;

export type RoutePath = keyof typeof routeContract;
export type RouteInput<P extends RoutePath> = z.input<(typeof routeContract)[P]["input"]>;
export type RouteOutput<P extends RoutePath> = z.output<(typeof routeContract)[P]["output"]>;
