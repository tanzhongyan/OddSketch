/** App codes carried in tRPC `data.appCode`. */
export const APP_ERROR_CODES = [
  "insufficient_points",
  "sold_out",
  "already_owned",
  "link_required",
] as const;
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

/** Codes of the room `error` message. */
export const ROOM_ERROR_CODES = ["room_full", "not_host", "settings_locked"] as const;
export type RoomErrorCode = (typeof ROOM_ERROR_CODES)[number];

/** Reasons of the room `submit_rejected` message. */
export const SUBMIT_REJECT_REASONS = ["off_theme"] as const;
export type SubmitRejectReason = (typeof SUBMIT_REJECT_REASONS)[number];

/** WebSocket close codes the Room object uses. */
export const CLOSE_CODES = {
  message_too_large: 4008,
  replaced: 4009,
  too_many_messages: 4029,
  unauthorized: 4401,
} as const;
export type CloseCodeName = keyof typeof CLOSE_CODES;
