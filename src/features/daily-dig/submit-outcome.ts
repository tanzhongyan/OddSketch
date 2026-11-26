export type SubmitOutcome =
  | { kind: "offline" }
  | { kind: "rate-limited"; waitMs: number }
  | { kind: "rejected" }
  | { kind: "sign-in" };

export type RetryAction =
  | { action: "resend-after"; ms: number }
  | { action: "sign-in-then-resend" }
  | { action: "wait-online" }
  | { action: "discard" };

const DEFAULT_RETRY_DELAY_MS = 5000;
const MAX_RETRY_DELAY_MS = 60000;

export function retryDelayMs(retryAfterSeconds: unknown): number {
  if (
    typeof retryAfterSeconds !== "number" ||
    Number.isNaN(retryAfterSeconds) ||
    !Number.isFinite(retryAfterSeconds) ||
    retryAfterSeconds <= 0
  ) {
    return DEFAULT_RETRY_DELAY_MS;
  }
  const ms = Math.round(retryAfterSeconds * 1000);
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(0, ms));
}

export function classifySubmitError(error: unknown): SubmitOutcome {
  if (typeof error !== "object" || error === null) {
    return { kind: "offline" };
  }

  const record = error as Record<string, unknown>;
  const data = record.data;
  if (typeof data !== "object" || data === null) {
    return { kind: "offline" };
  }

  const dataRecord = data as Record<string, unknown>;
  const code = dataRecord.code;

  if (code === "UNAUTHORIZED") {
    return { kind: "sign-in" };
  }

  if (code === "BAD_REQUEST" || code === "FORBIDDEN") {
    return { kind: "rejected" };
  }

  if (code === "TOO_MANY_REQUESTS") {
    return {
      kind: "rate-limited",
      waitMs: retryDelayMs(dataRecord.retryAfterSeconds),
    };
  }

  return { kind: "offline" };
}

export function planRetry(
  outcome: SubmitOutcome,
  attempt: { signInRetried: boolean },
): RetryAction {
  switch (outcome.kind) {
    case "rate-limited":
      return { action: "resend-after", ms: outcome.waitMs };
    case "sign-in":
      return attempt.signInRetried ? { action: "discard" } : { action: "sign-in-then-resend" };
    case "offline":
      return { action: "wait-online" };
    case "rejected":
      return { action: "discard" };
  }
}
