import { X } from "lucide-react";
import { Button } from "~/shared/components/ui/button";
import { site } from "~/shared/config/site";
import { cn } from "~/shared/lib/utils";
import type { SlotShape } from "../ad-slot-rules";
import { CrayonLink } from "./crayon-link";
import { focusOutline } from "./focus";

/** Empty sign on two posts with a gold spoon pinned to it. */
function HouseCardArt() {
  return (
    <svg viewBox="0 4 160 112" aria-hidden="true" className="block size-full">
      <rect
        x="16"
        y="14"
        width="128"
        height="72"
        rx="6"
        className="fill-card stroke-border"
        strokeWidth="3"
      />
      <path d="M44 86v26M116 86v26" className="stroke-border" strokeWidth="5" />
      <path d="M80 24v34" className="stroke-border" strokeWidth="3" />
      <circle cx="80" cy="66" r="11" className="fill-mode-daily stroke-border" strokeWidth="3" />
      <path
        d="M72 22l8 6 8-6v12l-8-6-8 6z"
        className="fill-pumpkin stroke-border"
        strokeWidth="2"
      />
    </svg>
  );
}

export interface BillboardCardProps {
  shape: SlotShape;
  /** `/sponsor` while sponsor_page is on, else null (renders plain text with no link). */
  supportHref: string | null;
  onHide: () => void;
  className?: string;
}

/**
 * The House_Card body rendered inside `AdSlot` when no pinned drawing fills the slot.
 * Never uses red/warning styling or banned words.
 */
export function BillboardCard({ shape, supportHref, onHide, className }: BillboardCardProps) {
  const hideButton = (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Hide for a week"
      onClick={onHide}
      className={cn(
        "size-11 shrink-0 rounded-full text-muted-foreground hover:bg-card hover:text-foreground",
        focusOutline,
      )}
    >
      <X aria-hidden="true" className="size-4" strokeWidth={2.4} />
    </Button>
  );

  if (shape === "wide") {
    return (
      <div
        className={cn(
          "@container flex h-full items-center gap-3 overflow-hidden px-3 py-2",
          className,
        )}
      >
        <div className="hidden h-[84px] w-[112px] shrink-0 overflow-hidden rounded-md border-2 border-border bg-card shadow-[2px_3px_0_var(--color-shadow)] @[400px]:block">
          <HouseCardArt />
        </div>
        <div className="flex h-full min-w-0 flex-1 flex-col justify-between gap-1">
          <div className="flex items-start justify-between gap-2">
            <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2 text-xs leading-5 font-bold">
              Billboard
            </span>
            <div className="-mt-2 -mr-2">{hideButton}</div>
          </div>
          <p className="m-0 text-xs leading-snug text-card-foreground @[340px]:text-[13px]">
            <b>The billboard keeps {site.name} free.</b> Supporters get an exclusive cosmetic.
          </p>
          {supportHref ? (
            <CrayonLink href={supportHref} className="w-fit text-sm leading-tight">
              See supporter gifts
            </CrayonLink>
          ) : (
            <span className="h-4" aria-hidden="true" />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn("flex h-full flex-col justify-between gap-2 overflow-hidden p-3.5", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2.5 text-xs leading-6 font-bold">
          Billboard
        </span>
        <div className="-my-2 -mr-2">{hideButton}</div>
      </div>
      <div className="h-[118px] w-full shrink-0 overflow-hidden rounded-md border-3 border-border bg-card shadow-[3px_4px_0_var(--color-shadow)]">
        <HouseCardArt />
      </div>
      <p className="m-0 text-sm leading-snug text-card-foreground">
        <b>The billboard keeps {site.name} free.</b> Supporters get an exclusive cosmetic.
      </p>
      {supportHref ? (
        <CrayonLink
          href={supportHref}
          look="button"
          tone="secondary"
          className="min-h-11 w-full text-xl"
        >
          See supporter gifts
        </CrayonLink>
      ) : null}
    </div>
  );
}
