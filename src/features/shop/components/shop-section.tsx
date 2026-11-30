import { LabelTag } from "~/shared/components/crayon/label-tag";
import type { Cosmetic, CosmeticKind } from "../ports";
import { type ItemContext, itemState, KIND_LABEL } from "../view-model";
import { ItemCard } from "./item-card";

export interface ShopSectionProps {
  kind: CosmeticKind;
  items: Cosmetic[];
  context: ItemContext;
  onBuy: (item: Cosmetic) => void;
  onEquip: (item: Cosmetic) => void;
  equipPendingId?: string | null;
  /** Heading level of the section title. */
  headingLevel?: 2 | 3;
}

/** One kind of cosmetic under a label tag, as a responsive grid of cards. */
export function ShopSection({
  kind,
  items,
  context,
  onBuy,
  onEquip,
  equipPendingId = null,
  headingLevel = 2,
}: ShopSectionProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={`shop-${kind}`} className="flex flex-col gap-4">
      <LabelTag tilt={kind === "character" || kind === "frame" ? "right" : "left"}>
        <Heading id={`shop-${kind}`} className="m-0 font-heading text-3xl leading-none">
          {KIND_LABEL[kind]}
        </Heading>
      </LabelTag>
      <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 min-[700px]:grid-cols-3 min-[1100px]:grid-cols-4">
        {items.map((item) => (
          <li key={item.id} className="min-w-0">
            <ItemCard
              item={item}
              state={itemState(item, context)}
              balance={context.balance}
              onBuy={onBuy}
              onEquip={onEquip}
              equipPending={equipPendingId === item.id}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
