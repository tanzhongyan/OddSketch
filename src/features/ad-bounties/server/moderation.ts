import type { Drawing } from "~/features/canvas-engine";

export type ModerationVerdict = "approved" | "pending" | "rejected";

export const REPORT_AUTO_HIDE_THRESHOLD = 3;

/** Sends every Request drawing to staff review (`pending`) without external AI moderation. */
export async function moderateAd(_entry: { strokes: Drawing }): Promise<ModerationVerdict> {
  return "pending";
}

/** Accepts admin-uploaded Request reference pictures without external AI moderation. */
export async function moderateImage(_image: {
  bytes: Uint8Array;
  contentType: string;
}): Promise<"clean" | "flagged"> {
  return "clean";
}
