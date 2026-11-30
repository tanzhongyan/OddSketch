import { site } from "~/shared/config/site";
import { cn } from "~/shared/lib/utils";
import { CrayonLink } from "./crayon-link";
import { StickerCard } from "./sticker-card";

/** The house billboard: an empty sign on two posts with a gold spoon pinned to it. */
function BillboardArt() {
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
        className="fill-destructive stroke-border"
        strokeWidth="2"
      />
    </svg>
  );
}

/**
 * The dashed billboard slot shown when no sponsor drawing fills it: the sign, one line on why the
 * billboard exists and a link to the supporter gifts.
 */
export function BillboardCard({ href, className }: { href: string; className?: string }) {
  return (
    <StickerCard
      variant="dashed"
      role="region"
      aria-label="Billboard slot"
      className={cn("gap-2 px-3.5 py-3.5", className)}
    >
      <span className="w-fit rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2.5 text-xs font-bold leading-6">
        Billboard
      </span>
      <div className="aspect-[16/10] w-full overflow-hidden rounded-md border-3 border-border bg-card shadow-[3px_4px_0_var(--color-shadow)]">
        <BillboardArt />
      </div>
      <p className="m-0 text-sm">
        <b>The billboard keeps {site.name} free.</b> Supporters get an exclusive cosmetic.
      </p>
      <CrayonLink href={href} look="button" tone="secondary" className="min-h-11 text-xl">
        See supporter gifts
      </CrayonLink>
    </StickerCard>
  );
}
