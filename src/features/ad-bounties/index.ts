export type { ModerationVerdict } from "./lib/client-rules";
export {
  appendSkipKey,
  castOutcome,
  slotSizeForRank,
} from "./lib/client-rules";
export type { CampaignStatus } from "./lib/lifecycle";
export { pairKey } from "./lib/pairing";
export type { SeedCampaignInput, SubmitAdInput } from "./schemas/ad-bounties";
export {
  AD_ROUND_MS,
  MAX_AD_DURATION_MS,
  MAX_SKIP_KEYS,
  MAX_SLOTS,
} from "./schemas/ad-bounties";
export type {
  BillboardAd,
  BillboardCampaign,
  BillboardResult,
  Duel,
  DuelAd,
  ReportedAd,
  SubmitAdResult,
} from "./types";

// UI exports
