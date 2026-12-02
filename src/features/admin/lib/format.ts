import { DATE_RANGE_MAX_DAYS } from "@repo/shared/contract";

const DAY_MS = 86_400_000;

/** Formats integer minor units with currency code (no floating-point rounding). */
export function formatMoney(amountMinor: number, currency: string): string {
  const sign = amountMinor < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(amountMinor));
  const major = Math.trunc(abs / 100);
  const minor = String(abs % 100).padStart(2, "0");
  return `${sign}${currency.toUpperCase()} ${major.toLocaleString("en-US")}.${minor}`;
}

/** Formats points as a whole number. */
export function formatPoints(points: number): string {
  return Math.trunc(points).toLocaleString("en-US");
}

/** Formats a ratio in [0, 1+] as a percentage, or "No data" when null. */
export function formatPercent(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return "No data";
  return `${(rate * 100).toFixed(1)}%`;
}

/** Formats a whole number or returns "No data" when null. */
export function formatCountOrNoData(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "No data";
  return Math.trunc(value).toLocaleString("en-US");
}

/** Formats a UTC ISO timestamp concisely without locale-dependent hydration drift. */
export function formatUtcTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** Returns today's UTC date string (YYYY-MM-DD). */
export function utcToday(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Shifts a YYYY-MM-DD date string by `deltaDays` in UTC. */
export function shiftUtcDate(dateStr: string, deltaDays: number): string {
  const ms = Date.parse(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(ms)) return dateStr;
  return new Date(ms + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

/** Default console date range: last `days` calendar days inclusive (default 30). */
export function defaultDateRange(today = utcToday(), days = 30): { from: string; to: string } {
  return {
    from: shiftUtcDate(today, -(days - 1)),
    to: today,
  };
}

/** Validates a YYYY-MM-DD date range against the 90-day cap. Returns an error message or null. */
export function validateDateRange(
  from: string,
  to: string,
  maxDays = DATE_RANGE_MAX_DAYS,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return "Enter valid YYYY-MM-DD dates.";
  }
  if (to < from) {
    return "The end date is before the start date.";
  }
  const spanDays =
    (Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS;
  if (spanDays > maxDays) {
    return `Date range can be at most ${maxDays} days apart.`;
  }
  return null;
}

export interface ErrorInfo {
  message: string;
  requestId: string | null;
  code: string | null;
}

/** Extracts user-facing error message, tRPC code, and `requestId` from an error object. */
export function extractErrorInfo(error: unknown): ErrorInfo {
  if (!error || typeof error !== "object") {
    return { message: "Something went wrong.", requestId: null, code: null };
  }
  const err = error as {
    message?: unknown;
    data?: { requestId?: unknown; code?: unknown };
  };
  return {
    message:
      typeof err.message === "string" && err.message.length > 0
        ? err.message
        : "Something went wrong.",
    requestId: typeof err.data?.requestId === "string" ? err.data.requestId : null,
    code: typeof err.data?.code === "string" ? err.data.code : null,
  };
}
