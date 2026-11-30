const BASE_MS = 250;
const CAP_MS = 5000;

/** Delay before reconnect attempt `attempt` (0 first): doubles from 250 ms, capped at 5 seconds. */
export function backoffMs(attempt: number): number {
  return Math.min(CAP_MS, BASE_MS * 2 ** Math.max(0, attempt));
}
