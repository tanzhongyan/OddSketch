"use client";

import { VOTE_MIN_DUELS, VOTE_POINTS, VOTE_POINTS_DAILY_MAX } from "@repo/shared/contract";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { useEffect, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";

export const HOW_VOTING_WORKS_STORAGE_KEY = "oddsketch.howVotingWorks.seen";

/**
 * Tracks whether this page load was the player's first visit, so React Strict Mode's effect
 * double-invocation and in-page re-mounts do not collapse the note before the player reads it.
 * A full page reload resets this flag and sees the stored key, starting collapsed.
 */
let markedSeenThisLoad = false;

export interface HowVotingWorksProps {
  /** Override initial state (used by Storybook stories to inspect open/collapsed states). */
  defaultOpen?: boolean;
  className?: string;
}

/**
 * Disclosure explaining blind OpenSkill voting, fairness rules, one-sided voter filtering, and
 * vote points. Starts open on a player's first visit and collapsed on return visits.
 */
export function HowVotingWorks({ defaultOpen, className }: HowVotingWorksProps) {
  const [open, setOpen] = useState(defaultOpen ?? true);

  useEffect(() => {
    if (defaultOpen !== undefined) return;
    try {
      const seen = window.localStorage.getItem(HOW_VOTING_WORKS_STORAGE_KEY);
      if (seen === "1" && !markedSeenThisLoad) {
        setOpen(false);
      } else {
        markedSeenThisLoad = true;
        window.localStorage.setItem(HOW_VOTING_WORKS_STORAGE_KEY, "1");
      }
    } catch {
      // Storage blocked: keep open by default.
    }
  }, [defaultOpen]);

  return (
    <StickerCard variant="dashed" className={cn("gap-0 p-0", className)}>
      <Button
        type="button"
        variant="ghost"
        aria-expanded={open}
        aria-controls="how-voting-works-body"
        onClick={() => setOpen((current) => !current)}
        className="flex h-auto min-h-12 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-left text-base font-bold text-foreground hover:bg-card/60"
      >
        <span className="inline-flex items-center gap-2">
          <Info aria-hidden="true" className="size-5 shrink-0 text-brand-purple-ink" />
          <span>How voting works</span>
        </span>
        {open ? (
          <ChevronUp aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        )}
      </Button>

      {open ? (
        <div
          id="how-voting-works-body"
          className="border-t-2 border-dashed border-border px-4 py-3"
        >
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed text-foreground">
            <li>Sides are shuffled, and you never see your own drawing or the same pair twice.</li>
            <li>Every drawing gets {VOTE_MIN_DUELS} duels before any drawing gets more.</li>
            <li>The ranking counts steady wins, so a few lucky wins cannot reach the top.</li>
            <li>If someone taps the same side every time, none of their votes count.</li>
            <li>
              Each counted vote earns {VOTE_POINTS} points when the Request closes, up to{" "}
              {VOTE_POINTS_DAILY_MAX} a day.
            </li>
          </ul>
        </div>
      ) : null}
    </StickerCard>
  );
}
