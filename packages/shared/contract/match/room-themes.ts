import { THEMES } from "../prompt-data";
import type { Theme, Tier } from "../prompt-tiers";

/** A theme a room deals from: classes in rank order, each with its fixed tier. */
export interface RoomTheme {
  readonly id: string;
  readonly prompt: string;
  readonly classes: readonly { readonly label: string; readonly tier: Tier }[];
}

/** The themes the Room object, the mock room server and the room settings form deal from. */
export const ROOM_THEMES: readonly RoomTheme[] = THEMES.filter(
  (theme: Theme) => theme.use === "DG",
);
