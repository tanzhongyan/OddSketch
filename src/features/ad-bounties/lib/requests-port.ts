import type { Drawing } from "~/features/canvas-engine";
import type { BillboardResult, Duel, ReportedAd, SubmitAdResult } from "../types";

/**
 * Everything the Doodle Requests screens need from a server. The screens use the fixture port
 * today; a tRPC-backed port (`ads`, `votes`, `admin` routes) replaces it with no caller change.
 * A failed call rejects with an error that carries `data.code` (a tRPC error code) and a message.
 */
export interface RequestsPort {
  billboard(input: { campaignId?: string }): Promise<BillboardResult>;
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
  readonly data: { code: string };
  constructor(code: string, message: string) {
    super(message);
    this.name = "PortError";
    this.data = { code };
  }
}

export function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("data" in error)) return undefined;
  const { data } = error as { data?: { code?: unknown } };
  return typeof data?.code === "string" ? data.code : undefined;
}

export const LINK_REQUIRED_MESSAGE = "Link your account to do this";

/** True when the server refused a guest on a linked-only action. */
export function isLinkRequired(error: unknown): boolean {
  return (
    errorCode(error) === "FORBIDDEN" &&
    error instanceof Error &&
    error.message === LINK_REQUIRED_MESSAGE
  );
}
