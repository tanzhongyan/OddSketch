/** Named billboard placements and their fixed box shapes. */
export const AD_SLOTS = {
  "home-billboard": { shape: "wide" },
  "home-sky-a": { shape: "sky-wide" },
  "home-sky-b": { shape: "sky-small" },
  "daily-side": { shape: "tall" },
  "daily-bottom": { shape: "wide" },
  "daily-summary": { shape: "wide" },
  "board-wall": { shape: "wide" },
} as const satisfies Record<string, { shape: "wide" | "tall" | "sky-wide" | "sky-small" }>;

export type SlotName = keyof typeof AD_SLOTS;
export type SlotShape = (typeof AD_SLOTS)[SlotName]["shape"];

export type SlotView = "waiting" | "drawing" | "house" | "board";

export type SlotEvent =
  | { type: "mount_empty" }
  | { type: "impression_accepted" }
  | { type: "missing_impression" }
  | { type: "hide_house" };

export interface SlotContext {
  /** True when no other slot on the page currently holds the page's single House_Card. */
  houseFree: boolean;
  /** True when the player hid the House_Card on this device within the last 7 days. */
  dismissed: boolean;
}

export const HOUSE_CARD_HIDE_KEY = "oddsketch-house-card-hidden-until";
export const HOUSE_CARD_HIDE_MS = 7 * 24 * 60 * 60 * 1000;

/** Unique landmark label per slot so pages with two slots stay axe-clean (`landmark-unique`). */
export const SLOT_LABELS: Record<SlotName, string> = {
  "home-billboard": "Billboard, home",
  "home-sky-a": "Billboard, sky left",
  "home-sky-b": "Billboard, sky right",
  "daily-side": "Billboard, side",
  "daily-bottom": "Billboard, bottom",
  "daily-summary": "Billboard, summary",
  "board-wall": "Billboard, wall",
};

/** Fixed box classes per shape, applied on both server and client frames to prevent layout shift. */
export const SLOT_SHAPE_CLASSES: Record<SlotShape, string> = {
  wide: "h-[140px] w-full max-w-[480px]",
  tall: "h-[340px] w-full max-w-[360px] min-[700px]:w-[300px]",
  "sky-wide": "h-[160px] w-[320px]",
  "sky-small": "h-[140px] w-[180px]",
};

/** True while the stored 7-day dismissal deadline has not passed. */
export function isHouseCardDismissed(hiddenUntilMs: number | null, nowMs: number): boolean {
  return hiddenUntilMs !== null && Number.isFinite(hiddenUntilMs) && hiddenUntilMs > nowMs;
}

function resolveFallback(context: SlotContext): "house" | "board" {
  return context.houseFree && !context.dismissed ? "house" : "board";
}

/** Pure state transition for one billboard slot. */
export function nextSlotView(view: SlotView, event: SlotEvent, context: SlotContext): SlotView {
  if (view === "waiting") {
    switch (event.type) {
      case "mount_empty":
      case "missing_impression":
        return resolveFallback(context);
      case "impression_accepted":
        return "drawing";
      case "hide_house":
        return "waiting";
    }
  }
  if (view === "house") {
    return event.type === "hide_house" ? "board" : "house";
  }
  if (view === "drawing") {
    return event.type === "missing_impression" ? resolveFallback(context) : "drawing";
  }
  return "board";
}
