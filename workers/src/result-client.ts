import {
  MATCH_RESULT_PATH,
  type MatchResultResponse,
  matchResultResponseSchema,
  POWERUP_VOID_PATH,
  WORKER_SECRET_HEADER,
} from "@repo/shared/contract";
import { logLine } from "./log";
import type { PendingRow } from "./room-storage";

/** A call the app has not answered in this long counts as failed and is retried. */
const DELIVERY_TIMEOUT_MS = 5000;
/** First retry delay; each later one doubles. */
const RETRY_FIRST_MS = 2000;
/** Longest wait between two tries. */
export const RETRY_MAX_MS = 10 * 60_000;
/** A call still failing this long after its first try is dropped. */
export const GIVE_UP_MS = 24 * 60 * 60_000;

export type Delivery =
  | { kind: "done"; credited: MatchResultResponse["credited"] | null }
  | { kind: "drop" }
  | { kind: "retry"; at: number };

/**
 * Only 400 (the app rejected the body, so a retry cannot help) is dropped at once. 401 (secret
 * mismatch during a rotation), 404 (route not deployed yet) and 429 retry until GIVE_UP_MS.
 */
const DROPPED_STATUS = 400;

const PATHS = { result: MATCH_RESULT_PATH, void: POWERUP_VOID_PATH } as const;

function matchIdOf(body: string): string {
  try {
    const { matchId } = JSON.parse(body) as { matchId?: unknown };
    return typeof matchId === "string" ? matchId : "";
  } catch {
    return "";
  }
}

/** Posts one stored result or void call to the app with the Worker secret and says what to do next. */
export async function deliver(
  row: PendingRow,
  env: Pick<Env, "APP_URL" | "WORKER_SECRET">,
  now: number,
): Promise<Delivery> {
  const path = PATHS[row.kind];
  let status = 0;
  let credited: MatchResultResponse["credited"] | null = null;
  try {
    const response = await fetch(`${env.APP_URL.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", [WORKER_SECRET_HEADER]: env.WORKER_SECRET },
      body: row.body,
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    });
    status = response.status;
    if (response.ok && row.kind === "result") {
      const parsed = matchResultResponseSchema.safeParse(await response.json().catch(() => null));
      credited = parsed.success ? parsed.data.credited : null;
    }
  } catch {
    status = 0;
  }
  if (status >= 200 && status < 300) return { kind: "done", credited };
  if (status === DROPPED_STATUS) {
    logLine({
      event: "delivery_dropped",
      path,
      status,
      bytes: row.body.length,
      matchId: matchIdOf(row.body),
    });
    return { kind: "drop" };
  }
  if (now - row.firstTry >= GIVE_UP_MS) {
    logLine({ event: "delivery_expired", path, status, attempts: row.attempts + 1 });
    return { kind: "drop" };
  }
  return { kind: "retry", at: now + Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** row.attempts) };
}
