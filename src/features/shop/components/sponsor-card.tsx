import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { itemCopy, sponsorTierLabel } from "../item-copy";
import type { Cosmetic } from "../ports";
import { ItemThumb } from "./item-art";

/** The gold sponsor sticker: one tier per sponsor gift, cheapest first. */
export function SponsorCard({
  gifts,
  onSponsor,
}: {
  gifts: readonly Cosmetic[];
  onSponsor: (item: Cosmetic) => void;
}) {
  if (gifts.length === 0) return null;
  const tierValue = (item: Cosmetic) => Number(item.sponsorTier?.replace(/\D/g, "") ?? 0);
  const sorted = [...gifts].sort((a, b) => tierValue(a) - tierValue(b));
  return (
    <StickerCard
      id="sponsor"
      role="region"
      aria-labelledby="sponsor-title"
      className="mt-6 gap-1 border-sponsor-gold py-4 min-[700px]:px-5"
    >
      <h2 id="sponsor-title" className="m-0 font-heading text-3xl leading-tight text-balance">
        Help us keep the graveyard open. Get something shiny.
      </h2>
      <p className="m-0 text-muted-foreground">
        Sponsors fund the shovels. Everything here is just for looks. A linked account is needed.
      </p>
      <ul className="m-0 mt-3 grid list-none gap-3.5 p-0 min-[700px]:grid-cols-3">
        {sorted.map((item) => {
          const tier = sponsorTierLabel(item.sponsorTier ?? "");
          return (
            <li key={item.id} className="min-w-0">
              <StickerCard className="h-full gap-2 border-sponsor-gold px-3 py-3">
                <span className="grid aspect-[3/2] place-items-center rounded-md border-2 border-dashed border-sponsor-gold bg-chip">
                  <ItemThumb item={item} alt="" className="h-[80%] w-auto max-w-[80%]" />
                </span>
                <p className="m-0 font-pixel text-3xl">{tier}</p>
                <h3 className="m-0 font-heading text-2xl leading-tight">{item.name}</h3>
                <p className="m-0 text-sm text-muted-foreground">{itemCopy(item.id).sponsorLine}</p>
                <CrayonButton
                  tone="primary"
                  onClick={() => onSponsor(item)}
                  className="mt-auto w-full text-2xl"
                >
                  Sponsor {tier}
                </CrayonButton>
              </StickerCard>
            </li>
          );
        })}
      </ul>
      <p className="m-0 mt-2.5 text-sm text-muted-foreground">
        Changed your mind? Refunds are easy, and the gold goes back in the box.
      </p>
    </StickerCard>
  );
}
