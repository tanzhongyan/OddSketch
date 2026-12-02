const GENERIC = "Something went wrong starting the room. Try again.";

const TEXT: Record<string, string> = {
  settings_locked: "Settings are locked while a match runs.",
  not_host: "Only the host can do that.",
  cannot_start: GENERIC,
  invalid_settings: "Those settings are not allowed.",
  pool_too_small: "Not enough players to start yet.",
  public_rooms_full: "All public rooms are in use, so this room stays private.",
};

/** Plain text for a room error code; unknown codes get the generic start message. */
export function roomErrorText(code: string): string {
  return TEXT[code] ?? GENERIC;
}
