import type { PowerUpId } from "@repo/shared/contract";
import { Eye, Hourglass, type LucideIcon, Ruler } from "lucide-react";
import type { PowerUpOffer } from "~/features/shop";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

const ICONS: Record<PowerUpId, LucideIcon> = {
  peek: Eye,
  hint: Ruler,
  extra_time: Hourglass,
};

export interface PowerUpStockProps {
  offers: readonly PowerUpOffer[];
}

/** Held power-up counts and today's free uses on the profile page. */
export function PowerUpStock({ offers }: PowerUpStockProps) {
  const active = offers.filter((offer) => offer.held > 0 || offer.freeToday > 0);
  return (
    <StickerCard role="region" aria-labelledby="power-ups-title" className="gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="power-ups-title" className="m-0 font-heading text-3xl leading-tight">
          Power-ups
        </h2>
        <CrayonLink href="/shop?kind=power-up">Get power-ups</CrayonLink>
      </div>
      {active.length === 0 ? (
        <p className="m-0 text-muted-foreground">No power-ups yet.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2.5 p-0 min-[700px]:grid-cols-3">
          {active.map((offer) => {
            const Icon = ICONS[offer.id];
            return (
              <li
                key={offer.id}
                className="flex items-center gap-3 rounded-[12px_16px_10px_14px] border-2 border-border bg-secondary px-3 py-2.5"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-md border-2 border-border bg-chip">
                  <Icon aria-hidden="true" strokeWidth={2.4} className="size-6 text-brand-purple" />
                </span>
                <div className="min-w-0">
                  <p className="m-0 font-heading text-xl leading-tight">{offer.name}</p>
                  <p className="m-0 text-sm font-bold">
                    {offer.held} held
                    {offer.freeToday > 0 ? ` · ${offer.freeToday} free today` : ""}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </StickerCard>
  );
}
