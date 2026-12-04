import { Megaphone } from "lucide-react";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { BOARD_COPY } from "../copy";

const copy = BOARD_COPY.advertiser;

/** The one advertiser card every Board screen ends with; "Partner with us" opens `/sponsor`. */
export function AdvertiserCard() {
  return (
    <aside aria-labelledby="advertiser-card" className="w-full">
      <StickerCard className="flex flex-col gap-4 p-5 min-[700px]:flex-row min-[700px]:items-center min-[700px]:justify-between min-[700px]:gap-6">
        <div className="flex min-w-0 items-start gap-3">
          <Megaphone aria-hidden="true" className="mt-1 size-8 shrink-0 text-brand-purple-ink" />
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="advertiser-card" className="m-0 font-heading text-3xl leading-tight">
              {copy.title}
            </h2>
            <p className="m-0 max-w-[48ch] text-lg text-pretty text-muted-foreground">
              {copy.line}
            </p>
          </div>
        </div>
        <CrayonLink look="button" tone="secondary" href={copy.href} className="shrink-0">
          {copy.action}
        </CrayonLink>
      </StickerCard>
    </aside>
  );
}
