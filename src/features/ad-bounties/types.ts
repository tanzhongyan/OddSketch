import type { Duel, RouteOutput } from "@repo/shared/contract";
import type { Drawing } from "~/features/canvas-engine";

export type {
  AdsListOutput,
  DoodleRequest,
  Duel,
  PinnedDrawing,
  ReferenceImage,
  RequestPrizes,
} from "@repo/shared/contract";

export type DuelAd = Extract<Duel, { done: false }>["left"];

export type SubmitAdResult = RouteOutput<"ads.submit">;

/** Moderation queue item used by the placeholder admin queue until admin-console replaces it. */
export type ReportedAd = {
  adId: string;
  reports: number;
  state: "pending" | "approved" | "rejected" | "hidden";
  strokes: Drawing;
};
