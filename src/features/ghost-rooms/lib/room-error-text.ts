const GENERIC = "Something went wrong starting the room. Try again.";

const TEXT: Record<string, string> = {
  settings_locked: "Settings are locked while a match runs.",
  not_host: "Only the host can do that.",
  // A refused start carries only its code, so both refusals show the generic message (R2.7).
  cannot_start: GENERIC,
  invalid_settings: "Those settings are not allowed.",
  pool_too_small: GENERIC,
  public_rooms_full: "All public rooms are in use, so this room stays private.",
  invalid_name: "The room could not use that name, so it still shows your old one.",
  name_taken: "Someone in this room already has that name, so it still shows your old one.",
  rename_too_soon: "Names can change once every few seconds, so the room still shows your old one.",
  rename_locked: "Names cannot change during a match, so the room still shows your old one.",
};

/** Plain text for a room error code; unknown codes get the generic start message. */
export function roomErrorText(code: string): string {
  return TEXT[code] ?? GENERIC;
}
