"use client";

import { track } from "@repo/shared/analytics";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { cn } from "~/shared/lib/utils";
import {
  AD_SLOTS,
  HOUSE_CARD_HIDE_KEY,
  HOUSE_CARD_HIDE_MS,
  isHouseCardDismissed,
  nextSlotView,
  SLOT_LABELS,
  SLOT_SHAPE_CLASSES,
  type SlotName,
  type SlotShape,
  type SlotView,
} from "./ad-slot-rules";
import { BillboardCard } from "./crayon/billboard-card";
import { CrayonLink } from "./crayon/crayon-link";

const IMPRESSION_VISIBLE_MS = 1_000;
const IMPRESSION_TIMEOUT_MS = 10_000;

/** Module-level page claim so at most one mounted slot shows the House_Card at a time. */
let claimedHouseOwner: string | null = null;

function isHouseFreeFor(ownerId: string): boolean {
  return claimedHouseOwner === null || claimedHouseOwner === ownerId;
}

function claimHouse(ownerId: string): boolean {
  if (claimedHouseOwner !== null && claimedHouseOwner !== ownerId) return false;
  claimedHouseOwner = ownerId;
  return true;
}

function releaseHouse(ownerId: string): void {
  if (claimedHouseOwner === ownerId) claimedHouseOwner = null;
}

function readDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(HOUSE_CARD_HIDE_KEY);
    if (!raw) return false;
    return isHouseCardDismissed(Number(raw), Date.now());
  } catch {
    return false;
  }
}

function writeDismissed(): void {
  try {
    window.localStorage.setItem(HOUSE_CARD_HIDE_KEY, String(Date.now() + HOUSE_CARD_HIDE_MS));
  } catch {
    // Ignore restricted storage modes.
  }
}

/** Small cork notice-board doodle for the Board_Card fallback. */
function BoardCardArt() {
  return (
    <svg viewBox="0 0 160 112" aria-hidden="true" className="block size-full">
      <rect
        x="18"
        y="14"
        width="124"
        height="72"
        rx="6"
        className="fill-cork stroke-pole"
        strokeWidth="5"
      />
      <rect
        x="32"
        y="26"
        width="54"
        height="46"
        rx="4"
        className="fill-card stroke-border"
        strokeWidth="2.5"
      />
      <path
        d="M40 42h36M40 54h28"
        className="stroke-border"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="96"
        y="28"
        width="34"
        height="34"
        rx="3"
        className="fill-mode-draw stroke-border"
        strokeWidth="2.5"
      />
      <circle cx="59" cy="24" r="4" className="fill-house-red stroke-border" strokeWidth="2" />
      <circle cx="113" cy="26" r="4" className="fill-house-red stroke-border" strokeWidth="2" />
      <path d="M44 88v18M116 88v18" className="stroke-pole" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

function BoardCard({ shape }: { shape: SlotShape }) {
  if (shape === "wide") {
    return (
      <div className="@container flex h-full items-center gap-3 overflow-hidden px-3 py-2">
        <div className="hidden h-[84px] w-[112px] shrink-0 overflow-hidden rounded-md border-2 border-border bg-card shadow-[2px_3px_0_var(--color-shadow)] @[400px]:block">
          <BoardCardArt />
        </div>
        <div className="flex h-full min-w-0 flex-1 flex-col justify-between gap-1">
          <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2 text-xs leading-5 font-bold">
            Billboard
          </span>
          <p className="m-0 text-sm leading-snug font-bold text-card-foreground">
            Open Requests: draw what someone asked for.
          </p>
          <CrayonLink href="/board" className="w-fit text-sm leading-tight">
            See Requests
          </CrayonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-2 overflow-hidden p-3.5">
      <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2.5 text-xs leading-6 font-bold">
        Billboard
      </span>
      <div className="h-[118px] w-full shrink-0 overflow-hidden rounded-md border-3 border-border bg-card shadow-[3px_4px_0_var(--color-shadow)]">
        <BoardCardArt />
      </div>
      <p className="m-0 text-sm leading-snug font-bold text-card-foreground">
        Open Requests: draw what someone asked for.
      </p>
      <CrayonLink href="/board" look="button" tone="secondary" className="min-h-11 w-full text-xl">
        See Requests
      </CrayonLink>
    </div>
  );
}

export type AdSlotProps = {
  slot: SlotName;
  /** `/sponsor` while sponsor_page is on, else null. The page reads the flag on the server. */
  supportHref: string | null;
  /** True while the caller is still fetching the pinned drawing; keeps the reserved frame without firing fallback. */
  loading?: boolean;
  className?: string;
} & ({ drawing: ReactNode; onImpression: () => Promise<boolean> } | { drawing: null });

/**
 * Shared fixed-size billboard frame. Reserves its registry dimensions on server and client,
 * tracks first-party impressions for a pinned drawing, and falls back to at most one House_Card
 * per page (or a Board_Card when already claimed or hidden for a week).
 */
export function AdSlot(props: AdSlotProps) {
  const { slot, supportHref, drawing, loading = false, className } = props;
  const onImpression = drawing !== null ? props.onImpression : undefined;
  const shape = AD_SLOTS[slot].shape;
  // Sky boards use the wide card layout; only the tall daily side board differs.
  const layout: "wide" | "tall" = shape === "tall" ? "tall" : "wide";
  const ownerId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<SlotView>("waiting");
  const impressionSentRef = useRef(false);
  const houseTrackedRef = useRef(false);

  const transitionToFallback = useCallback(
    (eventType: "mount_empty" | "missing_impression") => {
      setView((current) => {
        const dismissed = readDismissed();
        const houseFree = isHouseFreeFor(ownerId);
        const next = nextSlotView(current, { type: eventType }, { houseFree, dismissed });
        if (next === "house") {
          if (claimHouse(ownerId)) {
            if (!houseTrackedRef.current) {
              houseTrackedRef.current = true;
              void track({ event: "house_card_shown", properties: { slot } });
            }
            return "house";
          }
          return "board";
        }
        return next;
      });
    },
    [ownerId, slot],
  );

  useEffect(() => {
    return () => {
      releaseHouse(ownerId);
    };
  }, [ownerId]);

  useEffect(() => {
    if (loading) return;
    if (drawing === null) {
      transitionToFallback("mount_empty");
      return;
    }

    releaseHouse(ownerId);
    setView("waiting");

    const element = rootRef.current;
    if (!element || !onImpression) return;

    let cancelled = false;
    let visibleTimer: number | null = null;
    let timeoutTimer: number | null = null;
    impressionSentRef.current = false;

    const clearTimers = () => {
      if (visibleTimer !== null) {
        window.clearTimeout(visibleTimer);
        visibleTimer = null;
      }
      if (timeoutTimer !== null) {
        window.clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
    };

    const failSlot = () => {
      if (cancelled) return;
      clearTimers();
      transitionToFallback("missing_impression");
    };

    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      failSlot();
      return;
    }

    const startTimeoutOnce = () => {
      if (timeoutTimer !== null) return;
      timeoutTimer = window.setTimeout(failSlot, IMPRESSION_TIMEOUT_MS);
    };

    const handleVisible = () => {
      startTimeoutOnce();
      if (visibleTimer !== null || impressionSentRef.current) return;
      visibleTimer = window.setTimeout(() => {
        visibleTimer = null;
        if (cancelled || impressionSentRef.current) return;
        impressionSentRef.current = true;
        void Promise.resolve()
          .then(() => onImpression())
          .then((accepted) => {
            if (cancelled) return;
            if (accepted) {
              clearTimers();
              setView((current) =>
                nextSlotView(
                  current,
                  { type: "impression_accepted" },
                  { houseFree: false, dismissed: false },
                ),
              );
            }
          })
          .catch(() => {
            // Rejection counts as not accepted; the 10 s timeout decides.
          });
      }, IMPRESSION_VISIBLE_MS);
    };

    const handleHidden = () => {
      if (visibleTimer !== null) {
        window.clearTimeout(visibleTimer);
        visibleTimer = null;
      }
    };

    if (typeof IntersectionObserver === "undefined") {
      handleVisible();
      return () => {
        cancelled = true;
        clearTimers();
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.boundingClientRect.width === 0 || entry.boundingClientRect.height === 0) {
          failSlot();
          return;
        }
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          handleVisible();
        } else {
          handleHidden();
        }
      },
      { threshold: [0, 0.5] },
    );

    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
      clearTimers();
    };
  }, [drawing, loading, onImpression, ownerId, transitionToFallback]);

  const handleHideHouse = useCallback(() => {
    writeDismissed();
    releaseHouse(ownerId);
    setView((current) =>
      nextSlotView(current, { type: "hide_house" }, { houseFree: false, dismissed: true }),
    );
  }, [ownerId]);

  const handleMediaError = useCallback(() => {
    if (drawing !== null) {
      transitionToFallback("missing_impression");
    }
  }, [drawing, transitionToFallback]);

  return (
    <section
      ref={rootRef}
      aria-label={SLOT_LABELS[slot]}
      data-board-slot={slot}
      data-slot-shape={shape}
      className={cn(
        "box-border overflow-hidden rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-dashed border-border bg-secondary text-card-foreground shadow-[4px_5px_0_var(--color-shadow)]",
        SLOT_SHAPE_CLASSES[shape],
        className,
      )}
    >
      {view === "house" ? (
        <BillboardCard shape={layout} supportHref={supportHref} onHide={handleHideHouse} />
      ) : view === "board" ? (
        <BoardCard shape={layout} />
      ) : drawing !== null ? (
        <div
          onErrorCapture={handleMediaError}
          className="h-full w-full overflow-hidden bg-card text-card-foreground"
        >
          {drawing}
        </div>
      ) : (
        <div className="flex h-full flex-col justify-between p-3">
          <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2.5 text-xs leading-6 font-bold">
            Billboard
          </span>
        </div>
      )}
    </section>
  );
}
