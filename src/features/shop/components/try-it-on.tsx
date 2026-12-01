import { useEffect, useRef, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { useDockRaise } from "~/shared/hooks/use-floating-dock";
import { cn } from "~/shared/lib/utils";
import { itemCopy } from "../item-copy";
import type { Cosmetic } from "../ports";
import type { ItemAction } from "../view-model";
import { type Look, TryOnScene } from "./cosmetic-scene";
import { ItemThumb } from "./item-art";

export interface SelectedItemProps {
  item: Cosmetic;
  action: ItemAction;
  pending?: boolean;
  onAct: (item: Cosmetic, action: ItemAction) => void;
}

/** The action button for the selected item. A disabled redeem stays focusable so a tap explains it. */
function ActionButton({
  item,
  action,
  pending = false,
  onAct,
  compact = false,
}: SelectedItemProps & { compact?: boolean }) {
  const soft = action.kind === "redeem" && action.disabled;
  return (
    <CrayonButton
      tone="daily"
      aria-label={action.ariaLabel}
      disabled={(action.disabled && !soft) || pending}
      aria-disabled={soft || undefined}
      data-disabled={soft ? "" : undefined}
      onClick={() => onAct(item, action)}
      className={cn(compact ? "min-h-12 shrink-0 text-xl" : "min-h-12 self-start text-2xl")}
    >
      {compact ? action.short : action.label}
    </CrayonButton>
  );
}

/** The "Try it on" sticker: the selected item on the player, its copy and the one action. */
export function TryItOn({
  look,
  lookLabel,
  ...props
}: SelectedItemProps & { look: Look; lookLabel: string }) {
  const { item, action } = props;
  return (
    <StickerCard
      role="region"
      aria-label="Preview"
      className="gap-2.5 p-2.5 max-[699px]:grid max-[699px]:grid-cols-[132px_minmax(0,1fr)] max-[699px]:items-center max-[699px]:gap-x-3 max-[699px]:gap-y-1 min-[700px]:sticky min-[700px]:top-2 min-[700px]:p-3.5"
    >
      <h2 className="m-0 font-heading text-3xl max-[699px]:hidden">Try it on</h2>
      <TryOnScene look={look} label={lookLabel} />
      <div className="min-w-0">
        <p className="m-0 font-heading text-2xl leading-tight">{item.name}</p>
        <p className="m-0 text-sm text-pretty text-muted-foreground">
          {itemCopy(item.id).description}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 max-[699px]:hidden">
        <ActionButton {...props} />
        {action.disabled && action.kind === "none" && action.note !== action.label ? (
          <span className="text-sm text-muted-foreground">{action.note}</span>
        ) : null}
      </div>
      <p className="m-0 text-sm text-muted-foreground max-[699px]:col-span-2">
        Cosmetics change looks and sound only. They never change score.
      </p>
    </StickerCard>
  );
}

/** The phone bar above the tabs: the selected item and its action, always in reach. */
/** The height of an element while it shows, 0 while it is hidden. */
function useShownHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setHeight(node.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, height] as const;
}

export function BuyBar(props: SelectedItemProps) {
  const { item, action } = props;
  const [ref, height] = useShownHeight<HTMLDivElement>();
  useDockRaise(height > 0 ? height + 8 : 0);
  return (
    <StickerCard
      ref={ref}
      role="region"
      aria-label="Selected item"
      className="fixed inset-x-2 bottom-[76px] z-30 flex-row items-center gap-2.5 py-2 pr-2 pl-2.5 min-[700px]:hidden"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-md border-2 border-border bg-chip">
        <ItemThumb item={item} alt="" className="size-10" />
      </span>
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="m-0 truncate font-heading text-xl leading-tight">{item.name}</p>
        <p className="m-0 truncate text-sm">{action.note}</p>
      </div>
      <ActionButton {...props} compact />
    </StickerCard>
  );
}
