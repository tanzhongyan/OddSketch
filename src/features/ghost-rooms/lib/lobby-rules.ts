import type { Player } from "@repo/shared/contract";

/** Why the host cannot start yet, or null when the match can start. The server decides in the end. */
export function startBlockerText(players: readonly Player[], hostId: string | null): string | null {
  const here = players.filter((p) => p.connected);
  if (here.length < 2) return "Need at least 2 players to start.";
  const waiting = here.filter((p) => p.id !== hostId && !p.ready).length;
  if (waiting > 0) {
    return waiting === 1
      ? "Waiting for 1 player to get ready."
      : `Waiting for ${waiting} players to get ready.`;
  }
  return null;
}
