/** App codes carried in tRPC `data.appCode`. */
export const APP_ERROR_CODES = [
  "insufficient_points",
  "sold_out",
  "not_for_sale",
  "already_owned",
  "link_required",
  "round_already_submitted",
  "reference_image_invalid",
  "moderation_flagged",
  "moderation_unavailable",
  "request_not_open",
  "room_not_found",
  "power_up_not_allowed",
  "power_up_limit",
  "power_up_daily_limit",
  "held_limit",
  "round_closed",
  "feature_disabled",
  "public_rooms_full",
  "guest_token_invalid",
  "banned",
  "vote_cap_reached",
  "pair_not_issued",
  "name_invalid",
  "rate_limited",
] as const;
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

/** Codes of the room `error` message. */
export const ROOM_ERROR_CODES = [
  "room_full",
  "not_host",
  "settings_locked",
  "invalid_settings",
  "cannot_start",
  "pool_too_small",
  "public_rooms_full",
  "room_closed",
  "invalid_name",
  "name_taken",
  "rename_too_soon",
  "rename_locked",
] as const;
export type RoomErrorCode = (typeof ROOM_ERROR_CODES)[number];

/** Reasons of the room `submit_rejected` message. */
export const SUBMIT_REJECT_REASONS = ["off_theme"] as const;
export type SubmitRejectReason = (typeof SUBMIT_REJECT_REASONS)[number];

/** WebSocket close codes the Room object uses. */
export const CLOSE_CODES = {
  kicked: 4003,
  message_too_large: 4008,
  replaced: 4009,
  room_closed: 4010,
  too_many_messages: 4029,
  unauthorized: 4401,
} as const;
export type CloseCodeName = keyof typeof CLOSE_CODES;

/** tRPC error codes the app uses. Anything else is a bug. */
export const TRPC_ERROR_CODES = [
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "TOO_MANY_REQUESTS",
  "INTERNAL_SERVER_ERROR",
] as const;
export type TrpcErrorCode = (typeof TRPC_ERROR_CODES)[number];

/** HTTP status each tRPC code answers with. */
export const TRPC_HTTP_STATUS: Record<TrpcErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
};

/**
 * One row per app code: the tRPC code it travels under and when the server raises it.
 * The server puts the app code in `data.appCode`. The client branches on `appCode`, never on the message.
 */
export const APP_ERROR_TABLE: Record<AppErrorCode, { trpc: TrpcErrorCode; when: string }> = {
  insufficient_points: {
    trpc: "BAD_REQUEST",
    when: "cosmetics.buy, powerups.buy or powerups.use and the balance is below the price",
  },
  sold_out: { trpc: "CONFLICT", when: "cosmetics.buy and the stock is zero" },
  not_for_sale: {
    trpc: "CONFLICT",
    when: "cosmetics.buy for an ended or retired item, or one not sold for points",
  },
  already_owned: {
    trpc: "CONFLICT",
    when: "cosmetics.buy and an inventory row exists, or sponsor.checkout and a paid Order for the tier exists",
  },
  link_required: {
    trpc: "FORBIDDEN",
    when: "a guest calls a linked procedure, including powerups.buy and powerups.use",
  },
  round_already_submitted: {
    trpc: "CONFLICT",
    when: "daily.submit for a round that has a stored result with a different payload",
  },
  reference_image_invalid: {
    trpc: "BAD_REQUEST",
    when: "admin.seedCampaign picture is not PNG, JPEG or WebP, is over a limit or has no alt text",
  },
  moderation_flagged: {
    trpc: "BAD_REQUEST",
    when: "moderation flagged a Request picture or a drawing",
  },
  moderation_unavailable: {
    trpc: "INTERNAL_SERVER_ERROR",
    when: "the moderation call failed or timed out; nothing is stored",
  },
  request_not_open: {
    trpc: "CONFLICT",
    when: "ads.submit or votes.cast outside the draw or voting period",
  },
  room_not_found: { trpc: "NOT_FOUND", when: "rooms.lookup for a code with no live room" },
  power_up_not_allowed: {
    trpc: "BAD_REQUEST",
    when: "powerups.buy or powerups.use for a power-up that is switched off or not allowed in the mode",
  },
  power_up_limit: {
    trpc: "CONFLICT",
    when: "powerups.use when a use exists for this ranked round or room turn",
  },
  power_up_daily_limit: {
    trpc: "CONFLICT",
    when: "powerups.use when the player has used POWERUP_DAILY_USES_MAX power-ups today",
  },
  held_limit: {
    trpc: "CONFLICT",
    when: "powerups.buy when the player already holds POWERUP_HELD_MAX of that power-up",
  },
  round_closed: {
    trpc: "CONFLICT",
    when: "powerups.use with a ranked context for another date or a submitted round",
  },
  feature_disabled: {
    trpc: "NOT_FOUND",
    when: "a shop, sponsor or partner procedure while its feature flag is off",
  },
  public_rooms_full: {
    trpc: "CONFLICT",
    when: "rooms.create for a public room while PUBLIC_ROOMS_MAX public rooms are listed",
  },
  guest_token_invalid: {
    trpc: "BAD_REQUEST",
    when: "account.mergeGuest with a token that is invalid, expired, not anonymous or the caller's own",
  },
  banned: {
    trpc: "FORBIDDEN",
    when: "a banned player calls a protected or linked mutation",
  },
  vote_cap_reached: {
    trpc: "CONFLICT",
    when: "votes.cast and the voter already has VOTE_CAP_PER_REQUEST votes in the Request",
  },
  pair_not_issued: {
    trpc: "CONFLICT",
    when: "votes.cast for a pair the server did not issue to the voter, or whose issue expired",
  },
  name_invalid: {
    trpc: "BAD_REQUEST",
    when: "profile.rename with a name that fails checkDisplayName",
  },
  rate_limited: {
    trpc: "TOO_MANY_REQUESTS",
    when: "profile.rename after DISPLAY_NAME_CHANGES_PER_DAY changes in this UTC day",
  },
};

/** Codes without an app code: raised by the platform. `TOO_MANY_REQUESTS` carries `data.retryAfterSeconds`. */
export const PLATFORM_ERROR_TABLE = {
  UNAUTHORIZED: "no session on a protected procedure",
  FORBIDDEN: "link_required and banned carry the app code; other FORBIDDEN is a bug",
  NOT_FOUND:
    "unknown id, or any admin procedure for a caller who is not an admin at AAL2 (no hint, no message)",
  TOO_MANY_REQUESTS: "a limit class is exhausted; data.retryAfterSeconds is set",
  BAD_REQUEST: "input failed the contract schema",
} as const;
