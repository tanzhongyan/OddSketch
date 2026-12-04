import type { Db } from "~/server/db";
import { invalidateShared, readShared } from "~/server/shared-cache";
import type { AdsListOutput } from "../types";
import { listBillboard } from "./ads";

/** Cache tag on every billboard read; writers that change what the board shows invalidate it. */
export const BOARD_TAG = "board";

/** The billboard, or one Request, from the shared cache. Never holds viewer data. */
export function readBillboard(db: Db, campaignId?: string): Promise<AdsListOutput> {
  return readShared(() => listBillboard(db, campaignId), {
    key: ["ads.list", campaignId ?? "all"],
    tags: [BOARD_TAG],
  });
}

/** Call after a write that changes pins, moderation, or a Request's status or details. */
export function invalidateBoard(): void {
  invalidateShared(BOARD_TAG);
}
