"use client";

import type { PowerUpId, PowerUpOffer } from "@repo/shared/contract";
import { ChevronDown, Eye, Hourglass, type LucideIcon, Ruler, Sparkles } from "lucide-react";
import { type Ref, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/shared/components/ui/dropdown-menu";
import { cn } from "~/shared/lib/utils";
import { costOf, type PowerUpCost } from "../effects";

const OFFER_ICONS: Record<PowerUpId, LucideIcon> = {
  peek: Eye,
  hint: Ruler,
  extra_time: Hourglass,
};

const LINK_REASON = "Link your account to use power-ups";
const LINK_LABEL = "Login to unlock power-ups";

function costBadge(cost: PowerUpCost): string {
  switch (cost.kind) {
    case "free":
      return "Free today";
    case "held":
      return `${cost.held} held`;
    case "points":
      return `${cost.price.toLocaleString("en")} pts`;
  }
}

export interface PowerUpButtonProps {
  offers: readonly PowerUpOffer[];
  used: boolean;
  /** Custom disabled label when a power-up has already been used (e.g. `"Used this turn"`). */
  usedLabel?: string;
  isLinked: boolean;
  usesLeftToday: number;
  disabled?: boolean;
  loading?: boolean;
  onPick: (id: PowerUpId) => void;
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
}

/**
 * The round or turn power-up button: shows every disabled state as plain text and opens a
 * keyboard-operable menu of allowed offers with how each one pays.
 */
export function PowerUpButton({
  offers,
  used,
  usedLabel = "Used",
  isLinked,
  usesLeftToday,
  disabled = false,
  loading = false,
  onPick,
  buttonRef,
  className,
}: PowerUpButtonProps) {
  const [open, setOpen] = useState(false);

  let blockedLabel: string | null = null;
  if (loading) blockedLabel = "Loading power-ups...";
  else if (used) blockedLabel = usedLabel;
  else if (!isLinked) blockedLabel = LINK_REASON;
  else if (usesLeftToday <= 0) blockedLabel = "No power-ups left today";
  else if (disabled || offers.length === 0) blockedLabel = "Power-ups";

  if (blockedLabel !== null) {
    // The link reason is long: the button shows a short label, and its name starts with that label then gives the reason.
    const isLinkReason = blockedLabel === LINK_REASON;
    return (
      <CrayonButton
        ref={buttonRef}
        tone="secondary"
        disabled
        aria-label={isLinkReason ? `${LINK_LABEL}: ${LINK_REASON.toLowerCase()}` : undefined}
        className={cn("min-h-12 px-4 py-1.5 text-xl whitespace-normal", className)}
      >
        <Sparkles aria-hidden="true" className="size-5 shrink-0" />
        <span>{isLinkReason ? LINK_LABEL : blockedLabel}</span>
      </CrayonButton>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        render={
          <CrayonButton
            ref={buttonRef}
            tone="secondary"
            className={cn("min-h-12 px-4 text-xl", className)}
          />
        }
      >
        <Sparkles aria-hidden="true" className="size-5 shrink-0 text-brand-purple-ink" />
        <span>Power-ups</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-72 rounded-[14px_20px_12px_18px/18px_12px_20px_14px] border-3 border-border bg-card p-1.5 text-card-foreground shadow-[4px_5px_0_var(--color-shadow)] ring-0"
      >
        {offers.map((offer) => {
          const Icon = OFFER_ICONS[offer.id];
          const cost = costOf(offer);
          return (
            <DropdownMenuItem
              key={offer.id}
              onClick={() => {
                setOpen(false);
                onPick(offer.id);
              }}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-base font-bold text-card-foreground focus:bg-secondary focus:text-card-foreground",
                focusOutline,
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon
                  aria-hidden="true"
                  strokeWidth={2.4}
                  className="size-5 shrink-0 text-brand-purple-ink"
                />
                <span className="truncate">{offer.name}</span>
              </span>
              <span className="shrink-0 rounded-full border-2 border-border bg-secondary px-2 py-0.5 font-pixel text-xs text-card-foreground">
                {costBadge(cost)}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
