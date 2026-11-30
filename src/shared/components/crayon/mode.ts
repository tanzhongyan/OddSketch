import { Ghost, type LucideIcon, Pencil, Shovel } from "lucide-react";

/** The three game modes, each with its own accent token pair. */
export type Mode = "daily" | "multiplayer" | "draw";

/** Accent fill and the text colour that reads on it, the same in both themes. */
export const modeFill: Record<Mode, string> = {
  daily: "bg-mode-daily text-mode-daily-ink",
  multiplayer: "bg-mode-multiplayer text-mode-multiplayer-ink",
  draw: "bg-mode-draw text-mode-draw-ink",
};

export const modeIcon: Record<Mode, LucideIcon> = {
  daily: Shovel,
  multiplayer: Ghost,
  draw: Pencil,
};
