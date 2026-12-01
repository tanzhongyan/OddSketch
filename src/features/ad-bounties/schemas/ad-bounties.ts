import type { RouteInput } from "@repo/shared/contract";

export {
  MAX_AD_DURATION_MS,
  MAX_SKIP_KEYS,
  MAX_SLOTS,
  type SeedCampaignInput,
} from "@repo/shared/contract";

/** Client draw round duration in ms; the server allows MAX_AD_DURATION_MS for latency. */
export const AD_ROUND_MS = 30_000;

export type SubmitAdInput = RouteInput<"ads.submit">;
