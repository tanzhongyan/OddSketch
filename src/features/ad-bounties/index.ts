// biome-ignore-all assist/source/organizeImports: keep pure exports above the UI exports marker

export type { ModerationVerdict, PrizeCatalogueEntry } from "./lib/client-rules";
export {
  appendSkipKey,
  castOutcome,
  formatPrizes,
  slotSizeForRank,
} from "./lib/client-rules";
export type { CampaignStatus } from "./lib/lifecycle";
export { pairKey } from "./lib/pairing";
export { BOARD_COPY } from "./copy";
export type { SeedCampaignInput, SubmitAdInput } from "./schemas/ad-bounties";
export {
  AD_ROUND_MS,
  MAX_AD_DURATION_MS,
  MAX_SKIP_KEYS,
  MAX_SLOTS,
} from "./schemas/ad-bounties";
export type {
  AdsListOutput,
  DoodleRequest,
  Duel,
  DuelAd,
  PinnedDrawing,
  ReferenceImage,
  ReportedAd,
  RequestPrizes,
  SubmitAdResult,
} from "./types";

// UI exports
export { AdvertiserSection } from "./components/advertiser-section";
export { BillboardGridSkeleton } from "./components/billboard-grid";
export { BillboardView } from "./components/billboard-view";
export { CampaignView } from "./components/campaign-view";
export { DrawAdScreen } from "./components/draw-ad-screen";
export { LinkRequiredNotice } from "./components/link-required-notice";
/** @public */
export { PinnedDrawingSlot, type PinnedDrawingSlotProps } from "./components/pinned-drawing-slot";
export { RequestScreen } from "./components/request-screen";
export { VoteDuelView } from "./components/vote-duel-view";
export { useBillboard } from "./hooks/use-billboard";
