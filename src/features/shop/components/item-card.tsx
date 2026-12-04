import type { ReactNode } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import type { Cosmetic, PowerUpOffer } from "../ports";
import { type ItemAction, type ItemState, itemAction, itemNotes } from "../view-model";
import { ItemThumb } from "./item-art";
import { EventTag, RarityTag } from "./rarity-tag";

type Item = Cosmetic | PowerUpOffer;

export interface ActionButtonProps<T extends Item> {
  item: T;
  action: ItemAction;
  pending?: boolean;
  onAct: (item: T, action: ItemAction) => void;
  className?: string;
}

/**
 * The one action of an item: Redeem, Equip and the shortfall are buttons, Sponsor links to
 * `/sponsor`, every other state is plain text. The shortfall stays focusable so a press explains it.
 */
export function ActionButton<T extends Item>({
  item,
  action,
  pending = false,
  onAct,
  className,
}: ActionButtonProps<T>) {
  if (action.kind === "none") {
    return (
      <p
        className={cn(
          "m-0 flex min-h-11 items-center justify-center rounded-[14px_22px_12px_20px/20px_12px_22px_14px] border-2 border-dashed border-border px-3 text-center font-bold",
          className,
        )}
      >
        {action.label}
      </p>
    );
  }
  if (action.kind === "sponsor") {
    return (
      <CrayonLink
        look="button"
        href="/sponsor"
        aria-label={action.ariaLabel}
        className={cn(
          "min-h-11 border-rarity-ink bg-sponsor-gold px-3 text-xl text-rarity-ink hover:bg-sponsor-gold",
          className,
        )}
      >
        {action.label}
      </CrayonLink>
    );
  }
  const short = action.kind === "short";
  return (
    <CrayonButton
      tone={action.kind === "equip" ? "secondary" : "daily"}
      aria-label={action.ariaLabel}
      aria-disabled={short || undefined}
      data-disabled={short ? "" : undefined}
      disabled={pending}
      onClick={() => onAct(item, action)}
      className={cn("min-h-11 px-3 text-xl whitespace-normal", className)}
    >
      {pending && action.kind === "equip" ? "Equipping..." : action.label}
    </CrayonButton>
  );
}

/** The Try on control: the art and the name as one button, or plain when nothing can be tried. */
export function TryOnTitle({
  name,
  art,
  selected,
  onTryOn,
}: {
  name: string;
  art: ReactNode;
  selected: boolean;
  onTryOn?: () => void;
}) {
  const well = (
    <span className="grid aspect-[4/3] w-full place-items-center rounded-md border-2 border-border bg-chip">
      {art}
    </span>
  );
  const title = <span className="font-heading text-2xl leading-tight text-balance">{name}</span>;
  if (!onTryOn) {
    return (
      <>
        {well}
        <h3 className="m-0 font-normal">{title}</h3>
      </>
    );
  }
  return (
    <h3 className="m-0 font-normal">
      <Button
        variant="ghost"
        aria-label={`Try on ${name}`}
        aria-pressed={selected}
        onClick={onTryOn}
        className={cn(
          "flex h-auto w-full cursor-pointer flex-col items-stretch justify-start gap-2 rounded-md border-0 bg-transparent p-0 text-left font-normal whitespace-normal text-inherit transition-none hover:bg-transparent hover:text-inherit active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-transparent",
          focusOutline,
        )}
      >
        {well}
        <span aria-hidden="true" className="font-heading text-2xl leading-tight text-balance">
          {name}
        </span>
      </Button>
    </h3>
  );
}

/** The small lines under a description: stock, end date, perk, held and free counts. */
export function ItemNotes({ item }: { item: Item }) {
  const notes = itemNotes(item);
  if (notes.length === 0) return null;
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm font-bold">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

/** The sticker every shop card sits on; `tried` rings it while it shows in Try it on. */
const edgeClasses: Record<Cosmetic["rarity"] | "starter", string> = {
  starter: "",
  common: "border-4 border-rarity-common-edge",
  rare: "border-4 border-rarity-rare-edge",
  epic: "border-4 border-rarity-epic-edge",
  limited: "border-4 border-rarity-limited-edge",
  unobtainable: "border-4 border-rarity-unobtainable-edge",
};

/** The sticker every shop card sits on; `tried` rings it while it shows in Try it on. */
export function ShopCardShell({
  state,
  tried,
  rarity,
  sponsor = false,
  className,
  children,
}: {
  state: ItemState;
  tried: boolean;
  /** Draws the 4 px rarity edge. Starter and undefined keep the normal border. */
  rarity?: Cosmetic["rarity"] | "starter";
  sponsor?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <StickerCard
      data-state={state}
      className={cn(
        "relative h-full gap-2 px-3 py-3",
        rarity && !sponsor && edgeClasses[rarity],
        tried && "outline-3 outline-offset-3 outline-foreground",
        sponsor && "border-4 border-sponsor-gold",
        state === "revoked" && "border-dashed",
        className,
      )}
    >
      {children}
    </StickerCard>
  );
}

export interface ItemCardProps {
  item: Cosmetic;
  state: ItemState;
  /** The viewer's points, for the shortfall on a too-poor card. */
  balance: number;
  /** Everyone owns it from the first visit. */
  starter?: boolean;
  /** It shows in Try it on now. */
  selected?: boolean;
  /** An equip of this item is in flight. */
  pending?: boolean;
  /** Leave out where nothing can be tried, such as the profile inventory. */
  onTryOn?: (item: Cosmetic) => void;
  onAct: (item: Cosmetic, action: ItemAction) => void;
  className?: string;
  /** Two columns wide: the picture on the left, the text and the action on the right. */
  wide?: boolean;
  /** Replaces the shop's own action (the link to /sponsor) with a caller's control. */
  action?: ReactNode;
}

/** One cosmetic: the Try on control, its rarity, copy and notes, then its own action. */
export function ItemCard({
  item,
  state,
  balance,
  starter = false,
  selected = false,
  pending = false,
  onTryOn,
  onAct,
  className,
  wide = false,
  action,
}: ItemCardProps) {
  const sponsor = item.obtain === "sponsor";
  if (wide) {
    const art = <ItemThumb item={item} className="h-[80%] w-auto max-w-[80%] max-h-24" />;
    const well = (
      <span className="grid aspect-[4/3] w-full place-items-center rounded-md border-2 border-border bg-chip">
        {art}
      </span>
    );
    return (
      <ShopCardShell
        state={state}
        tried={selected}
        rarity={starter ? "starter" : item.rarity}
        sponsor={sponsor}
        className={cn("grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3", className)}
      >
        {onTryOn ? (
          <Button
            variant="ghost"
            aria-label={`Try on ${item.name}`}
            aria-pressed={selected}
            onClick={() => onTryOn(item)}
            className={cn(
              "flex h-auto w-full cursor-pointer flex-col items-stretch justify-start rounded-md border-0 bg-transparent p-0 text-left font-normal whitespace-normal text-inherit transition-none hover:bg-transparent hover:text-inherit active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-transparent",
              focusOutline,
            )}
          >
            {well}
          </Button>
        ) : (
          well
        )}
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="m-0 font-normal">
            <span className="font-heading text-2xl leading-tight text-balance">{item.name}</span>
          </h3>
          <span className="flex flex-wrap items-center gap-1">
            <RarityTag rarity={starter ? "starter" : item.rarity} />
            {sponsor ? (
              <>
                <EventTag sponsor>Sponsor</EventTag>
                <span
                  aria-hidden="true"
                  className="font-heading text-lg leading-none text-sponsor-gold motion-safe:animate-pulse"
                >
                  ✦
                </span>
              </>
            ) : null}
          </span>
          {item.description ? (
            <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">
              {item.description}
            </p>
          ) : null}
          <ItemNotes item={item} />
          {action ?? (
            <ActionButton
              item={item}
              action={itemAction(item, state, balance)}
              pending={pending}
              onAct={onAct}
              className="mt-auto w-full"
            />
          )}
        </div>
      </ShopCardShell>
    );
  }
  return (
    <ShopCardShell
      state={state}
      tried={selected}
      rarity={starter ? "starter" : item.rarity}
      sponsor={sponsor}
      className={className}
    >
      <TryOnTitle
        name={item.name}
        selected={selected}
        onTryOn={onTryOn ? () => onTryOn(item) : undefined}
        art={<ItemThumb item={item} className="h-[80%] w-auto max-w-[80%] max-h-24" />}
      />
      <span className="flex flex-wrap items-center gap-1">
        <RarityTag rarity={starter ? "starter" : item.rarity} />
        {sponsor ? (
          <>
            <EventTag sponsor>Sponsor</EventTag>
            <span
              aria-hidden="true"
              className="font-heading text-lg leading-none text-sponsor-gold motion-safe:animate-pulse"
            >
              ✦
            </span>
          </>
        ) : null}
      </span>
      {item.description ? (
        <p className="m-0 text-base text-pretty text-muted-foreground min-[700px]:text-sm">
          {item.description}
        </p>
      ) : null}
      <ItemNotes item={item} />
      {action ?? (
        <ActionButton
          item={item}
          action={itemAction(item, state, balance)}
          pending={pending}
          onAct={onAct}
          className="mt-auto w-full"
        />
      )}
    </ShopCardShell>
  );
}
