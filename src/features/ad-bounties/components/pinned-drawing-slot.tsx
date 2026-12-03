"use client";

import { useCallback, useState } from "react";
import { ReplayCanvas } from "~/features/canvas-engine";
import { AdSlot } from "~/shared/components/ad-slot";
import { AD_SLOTS, type SlotName, type SlotShape } from "~/shared/components/ad-slot-rules";
import { focusOutline } from "~/shared/components/crayon/focus";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { useRequestsPort } from "../hooks/use-requests-port";
import { reportView } from "../lib/report-view";
import type { PinnedDrawing } from "../types";
import { RequesterLine } from "./requester-line";

export interface PinnedDrawingSlotProps {
  slot: SlotName;
  drawing: PinnedDrawing | null;
  /** `/sponsor` while sponsor_page is on, else null. */
  supportHref: string | null;
  /** True while the pinned drawing query is still loading. */
  loading?: boolean;
  /** Override impression reporting for stories or tests; defaults to the `ads.view` route. */
  onImpression?: (drawing: PinnedDrawing, slot: SlotName) => Promise<boolean>;
  className?: string;
}

/** Presentational pinned drawing inside a fixed-size billboard frame. */
function PinnedDrawingContent({ drawing, shape }: { drawing: PinnedDrawing; shape: SlotShape }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const active = hovered || focused || replayNonce > 0;

  if (shape === "sky-small") {
    // 180x140 board: drawing on top at 4:3, artist line under it. Shortcut: fixed size, upgrade if the board size changes.
    return (
      <figure
        aria-label={`Pinned drawing by ${drawing.artistHandle}`}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        className="m-0 flex h-full w-full flex-col items-center justify-between gap-0.5 overflow-hidden p-1.5"
      >
        <Button
          type="button"
          variant="ghost"
          onClick={() => setReplayNonce((n) => n + 1)}
          aria-label={`Replay drawing by ${drawing.artistHandle}`}
          className={cn(
            "h-[96px] w-[128px] shrink-0 overflow-hidden rounded-md border-2 border-border bg-card p-0 shadow-[2px_3px_0_var(--color-shadow)] hover:bg-card",
            focusOutline,
          )}
        >
          <ReplayCanvas
            key={replayNonce}
            strokes={drawing.strokes}
            playing={active}
            showControl={false}
            className="h-[96px] w-[128px] border-0 shadow-none"
          />
        </Button>
        <figcaption className="m-0 w-full min-w-0 truncate text-center text-xs leading-4 text-card-foreground">
          <span className="font-bold">{drawing.artistHandle}</span>
        </figcaption>
      </figure>
    );
  }

  if (shape !== "tall") {
    return (
      <figure
        aria-label={`Pinned drawing by ${drawing.artistHandle}`}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
        }}
        className="m-0 flex h-full w-full items-center gap-3 overflow-hidden px-3 py-2"
      >
        <Button
          type="button"
          variant="ghost"
          onClick={() => setReplayNonce((n) => n + 1)}
          aria-label={`Replay drawing by ${drawing.artistHandle}`}
          className={cn(
            "h-[102px] w-[136px] shrink-0 overflow-hidden rounded-md border-2 border-border bg-card p-0 shadow-[2px_3px_0_var(--color-shadow)] hover:bg-card",
            focusOutline,
          )}
        >
          <ReplayCanvas
            key={replayNonce}
            strokes={drawing.strokes}
            playing={active}
            showControl={false}
            className="h-[102px] w-[136px] border-0 shadow-none"
          />
        </Button>
        <figcaption className="flex h-full min-w-0 flex-1 flex-col justify-between gap-1 overflow-hidden">
          <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-secondary px-2 text-xs leading-5 font-bold">
            Billboard
          </span>
          <p className="m-0 truncate text-sm leading-snug text-card-foreground">
            <span className="font-bold">{drawing.artistHandle}</span>{" "}
            <span className="text-muted-foreground">the {drawing.artistCharacter}</span>
          </p>
          <RequesterLine
            name={drawing.requesterName}
            link={drawing.requesterLink}
            className="truncate text-xs"
          />
        </figcaption>
      </figure>
    );
  }

  return (
    <figure
      aria-label={`Pinned drawing by ${drawing.artistHandle}`}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      className="m-0 flex h-full w-full flex-col justify-between gap-2 overflow-hidden p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-secondary px-2 text-xs leading-5 font-bold">
          Billboard
        </span>
      </div>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setReplayNonce((n) => n + 1)}
        aria-label={`Replay drawing by ${drawing.artistHandle}`}
        className={cn(
          "mx-auto h-[201px] w-[268px] max-w-full shrink-0 overflow-hidden rounded-md border-2 border-border bg-card p-0 shadow-[2px_3px_0_var(--color-shadow)] hover:bg-card",
          focusOutline,
        )}
      >
        <ReplayCanvas
          key={replayNonce}
          strokes={drawing.strokes}
          playing={active}
          showControl={false}
          className="h-[201px] w-[268px] border-0 shadow-none"
        />
      </Button>
      <figcaption className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
        <p className="m-0 truncate text-sm leading-snug text-card-foreground">
          <span className="font-bold">{drawing.artistHandle}</span>{" "}
          <span className="text-muted-foreground">the {drawing.artistCharacter}</span>
        </p>
        <RequesterLine
          name={drawing.requesterName}
          link={drawing.requesterLink}
          className="truncate text-xs"
        />
      </figcaption>
    </figure>
  );
}

/**
 * Renders a pinned Request drawing inside the shared fixed-size `AdSlot`, with hover/focus replay
 * and impression reporting through `ads.view`. Falls back to `House_Card` (or `Board_Card`) when empty
 * or when no impression is accepted within 10 seconds.
 */
export function PinnedDrawingSlot({
  slot,
  drawing,
  supportHref,
  loading = false,
  onImpression,
  className,
}: PinnedDrawingSlotProps) {
  const shape = AD_SLOTS[slot].shape;
  const port = useRequestsPort();

  const reportImpression = useCallback(async () => {
    if (!drawing) return false;
    if (onImpression) return onImpression(drawing, slot);
    return reportView(port, slot, drawing.id);
  }, [drawing, onImpression, port, slot]);

  if (!drawing) {
    return (
      <AdSlot
        slot={slot}
        drawing={null}
        loading={loading}
        supportHref={supportHref}
        className={className}
      />
    );
  }

  return (
    <AdSlot
      slot={slot}
      supportHref={supportHref}
      loading={loading}
      className={className}
      drawing={<PinnedDrawingContent drawing={drawing} shape={shape} />}
      onImpression={reportImpression}
    />
  );
}
