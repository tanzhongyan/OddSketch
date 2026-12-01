import type { RoomSettings, UserId } from "@repo/shared/contract";
import { roomEligible } from "@repo/shared/contract";
import type { RoomPresence } from "../schemas/messages";
import type { RoomTheme } from "./themes";

export type StartBlocker = "need_two" | "not_ready" | "theme_too_small";

export function startBlocker(args: {
  presence: Readonly<Record<UserId, RoomPresence>>;
  hostId: UserId;
  settings: RoomSettings;
  themes: readonly RoomTheme[];
}): StartBlocker | null {
  const entries = Object.entries(args.presence);
  if (entries.length < 2) {
    return "need_two";
  }

  for (const [id, player] of entries) {
    if (id !== args.hostId && !player.ready) {
      return "not_ready";
    }
  }

  const { category } = args.settings;
  if (category.mode === "fixed") {
    const theme = args.themes.find((t) => t.id === category.themeId);
    if (theme && !roomEligible(theme, entries.length)) {
      return "theme_too_small";
    }
  }

  return null;
}
