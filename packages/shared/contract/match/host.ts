/** The earliest-joined player, ties broken by user id; null for an empty list. */
export function electHost(players: readonly { id: string; joinedAt: number }[]): string | null {
  let best: { id: string; joinedAt: number } | null = null;
  for (const p of players) {
    if (!best || p.joinedAt < best.joinedAt || (p.joinedAt === best.joinedAt && p.id < best.id)) {
      best = p;
    }
  }
  return best?.id ?? null;
}
