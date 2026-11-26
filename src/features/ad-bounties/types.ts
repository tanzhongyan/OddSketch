import type { Drawing } from "~/features/canvas-engine";

export type BillboardCampaign = {
  id: string;
  brand: string;
  brief: string;
  link: string;
  prize: string;
  status: "live" | "voting" | "pinned";
  endsAt: Date;
  votingEndsAt: Date;
  slots: number;
};

export type BillboardAd = {
  id: string;
  campaignId: string;
  rank: number;
  strokes: Drawing;
  brand: string;
  link: string;
  prize: string;
  artistHandle: string;
  artistCharacter: string;
};

export type BillboardResult = {
  campaigns: BillboardCampaign[];
  ads: BillboardAd[];
};

export type DuelAd = {
  adId: string;
  strokes: Drawing;
};

export type Duel =
  | { done: true }
  | {
      done: false;
      left: DuelAd;
      right: DuelAd;
      brand: string;
      brief: string;
    };

export type ReportedAd = {
  adId: string;
  reports: number;
  state: "pending" | "approved" | "rejected" | "hidden";
  strokes: Drawing;
};

export type SubmitAdResult = {
  adId: string;
  moderationState: "approved" | "pending" | "rejected";
};
