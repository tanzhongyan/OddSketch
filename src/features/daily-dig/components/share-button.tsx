"use client";

import { useTheme } from "next-themes";
import { useMemo } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { type SharePayload, useShareSheet } from "~/shared/components/share";
import { paintToPng } from "~/shared/lib/canvas-card";
import { cn } from "~/shared/lib/utils";
import type { RunSummary } from "../run/model";
import { buildRunShareText, cumulativeDepths, toShareRounds } from "../run/view";
import { dailyShareUrl } from "../share-link";
import { buildCard, paintShareCard } from "./share-card";

export interface ShareButtonProps {
  summary: Pick<RunSummary, "dayNumber" | "date" | "rounds">;
  accountName?: string;
  className?: string;
}

const FILE_NAME = "oddsketch-daily-dig.png";

/**
 * The day's one-line result, its 1080 by 1350 card, and a link whose preview shows the depth.
 * No server call, no label (R11.3, R11.8).
 */
export function dailySharePayload(
  summary: ShareButtonProps["summary"],
  options: { variant: "light" | "dark"; accountName?: string },
): SharePayload {
  const rounds = toShareRounds(summary.rounds);
  return {
    title: "Share your dig",
    text: buildRunShareText({ dayNumber: summary.dayNumber, rounds }),
    url: dailyShareUrl(cumulativeDepths(rounds).at(-1) ?? 0),
    image: () =>
      paintToPng((canvas) => paintShareCard(buildCard(summary, options), canvas), FILE_NAME),
    utm: { campaign: "daily_result" },
  };
}

/** Opens the share sheet for the day's result. */
export function ShareButton({ summary, accountName, className }: ShareButtonProps) {
  const { resolvedTheme } = useTheme();
  const variant = resolvedTheme === "dark" ? "dark" : "light";
  const payload = useMemo(
    () => dailySharePayload(summary, { variant, accountName }),
    [summary, variant, accountName],
  );
  const { open, sheet } = useShareSheet(payload);

  return (
    <div className={cn("flex flex-col items-start gap-3", className)}>
      <CrayonButton tone="daily" size="lg" onClick={open}>
        Share your dig
      </CrayonButton>
      {sheet}
    </div>
  );
}
