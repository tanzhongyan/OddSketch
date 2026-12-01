import type { RoomCode, RoomSettings } from "@repo/shared/contract";
import type { Theme } from "~/features/daily-dig";
import type { RoomCard, RoomPresence } from "../schemas/messages";

export function buildRoomCard(args: {
  code: RoomCode;
  hostPresence: RoomPresence;
  playerCount: number;
  settings: RoomSettings;
  themes: readonly Theme[];
}): RoomCard {
  let cardCategory = "Rotating";
  const { category } = args.settings;
  if (category.mode === "fixed") {
    const fixedTheme = args.themes.find((t) => t.id === category.themeId);
    cardCategory = fixedTheme ? fixedTheme.prompt : "Fixed";
  }

  const status: "lobby" | "playing" =
    args.hostPresence.host?.phase === "lobby" ? "lobby" : "playing";

  return {
    code: args.code,
    hostHandle: args.hostPresence.handle,
    players: args.playerCount,
    maxPlayers: args.settings.maxPlayers,
    category: cardCategory,
    status,
  };
}
