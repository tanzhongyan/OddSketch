import type { AppErrorCode } from "@repo/shared/contract";
import type { Drawing } from "~/features/canvas-engine";
import type { AdsListOutput, Duel, ReportedAd, SubmitAdResult } from "../types";
import { castOutcome } from "./client-rules";

/**
 * Everything the Doodle Requests screens need from a server. The screens use the fixture port
 * today; a tRPC-backed port (`ads`, `votes`, `admin` routes) replaces it with no caller change.
 * A failed call rejects with an error that carries `data.code` (a tRPC error code), optional
 * `data.appCode` (an application error code) and a message.
 */
export interface RequestsPort {
  billboard(input: { campaignId?: string }): Promise<AdsListOutput>;
  submit(input: { campaignId: string; strokes: Drawing }): Promise<SubmitAdResult>;
  duel(input: { campaignId: string; skip: string[] }): Promise<Duel>;
  cast(input: { campaignId: string; winnerId: string; loserId: string }): Promise<{ ok: true }>;
  report(input: { adId: string }): Promise<{ ok: true }>;
  reviewReports(): Promise<ReportedAd[]>;
  approve(input: { adId: string }): Promise<{ ok: true }>;
  reject(input: { adId: string }): Promise<{ ok: true }>;
  hide(input: { adId: string }): Promise<{ ok: true }>;
}

/** A port error shaped like a tRPC client error, so screens read one shape from either port. */
export class PortError extends Error {
  readonly data: { code: string; appCode?: AppErrorCode };
  constructor(code: string, message: string, appCode?: AppErrorCode) {
    super(message);
    this.name = "PortError";
    this.data = appCode ? { code, appCode } : { code };
  }
}

export function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("data" in error)) return undefined;
  const { data } = error as { data?: { code?: unknown } };
  return typeof data?.code === "string" ? data.code : undefined;
}

export function appErrorCode(error: unknown): AppErrorCode | undefined {
  if (typeof error !== "object" || error === null || !("data" in error)) return undefined;
  const { data } = error as { data?: { appCode?: unknown } };
  return typeof data?.appCode === "string" ? (data.appCode as AppErrorCode) : undefined;
}

export const LINK_REQUIRED_MESSAGE = "Link your account to do this";

/** True when the server refused a guest on a linked-only action. */
export function isLinkRequired(error: unknown): boolean {
  if (appErrorCode(error) === "link_required") return true;
  return (
    errorCode(error) === "FORBIDDEN" &&
    error instanceof Error &&
    error.message === LINK_REQUIRED_MESSAGE
  );
}

/** True when a Request is outside its draw or voting window. */
export function isRequestNotOpen(error: unknown): boolean {
  return appErrorCode(error) === "request_not_open";
}

/** True when a vote cast error means the voter already voted that pair and can advance silently. */
export function isHandledCastError(error: unknown): boolean {
  const code = errorCode(error);
  return Boolean(
    error && code !== undefined && !isRequestNotOpen(error) && castOutcome(code) === "next",
  );
}

/** Returns the error to display on the duel screen, suppressing handled duplicate-vote conflicts. */
export function visibleDuelError(queryError: Error | null, castError: Error | null): Error | null {
  return queryError ?? (isHandledCastError(castError) ? null : castError);
}
