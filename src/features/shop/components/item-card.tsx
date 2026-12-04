import { BadgeCheck, Check, Eye, type LucideIcon, Sparkles } from "lucide-react";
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
import { RarityTag } from "./rarity-tag";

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
  feature = false,
  onTryOn,
}: {
  name: string;
  art: ReactNode;
  selected: boolean;
  /** The 2 by 2 tile: a bigger picture well and name. */
  feature?: boolean;
  onTryOn?: () => void;
}) {
  const well = (
    <span
      className={cn(
        "grid w-full place-items-center rounded-md border-2 border-border bg-chip",
        feature
          ? "aspect-[16/9] min-[700px]:aspect-auto min-[700px]:min-h-48 min-[700px]:flex-1"
          : "aspect-[4/3]",
      )}
    >
      {art}
    </span>
  );
  const nameClass = cn(
    "font-heading leading-tight text-balance",
    feature ? "text-3xl min-[700px]:text-4xl" : "text-2xl",
  );
  const title = <span className={nameClass}>{name}</span>;
  // The 2 by 2 tile is as tall as two rows, so its picture grows to fill the spare height.
  const grow = feature && "min-[700px]:flex min-[700px]:flex-1 min-[700px]:flex-col";
  if (!onTryOn) {
    return (
      <>
        {well}
        <h3 className="m-0 font-normal">{title}</h3>
      </>
    );
  }
  return (
    <h3 className={cn("m-0 font-normal", grow)}>
      <Button
        variant="ghost"
        aria-label={`Try on ${name}`}
        aria-pressed={selected}
        onClick={onTryOn}
        className={cn(
          "flex h-auto w-full cursor-pointer flex-col items-stretch justify-start gap-2 rounded-md border-0 bg-transparent p-0 text-left font-normal whitespace-normal text-inherit transition-none hover:bg-transparent hover:text-inherit active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-transparent",
          feature && "min-[700px]:flex-1",
          focusOutline,
        )}
      >
        {well}
        <span aria-hidden="true" className={nameClass}>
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

const edgeClasses: Record<Cosmetic["rarity"] | "starter", string> = {
  starter: "",
  common: "border-4 border-rarity-common-edge",
  rare: "border-4 border-rarity-rare-edge",
  epic: "border-4 border-rarity-epic-edge",
  limited: "border-4 border-rarity-limited-edge",
  unobtainable: "border-4 border-rarity-unobtainable-edge",
};

/** What the corner badge says: worn now, showing in Try it on, or the picked power-up. */
export type CardBadge = "equipped" | "trying" | "selected";

const BADGES: Record<CardBadge, { label: string; Icon: LucideIcon }> = {
  equipped: { label: "Equipped", Icon: BadgeCheck },
  trying: { label: "Trying on", Icon: Eye },
  selected: { label: "Selected", Icon: Check },
};

/** An ink pill with an icon and a word, pinned to a card's top right corner. */
export function StatusBadge({ badge, className }: { badge: CardBadge; className?: string }) {
  const { label, Icon } = BADGES[badge];
  return (
    <span
      data-badge={badge}
      className={cn(
        "pointer-events-none absolute top-2 right-2 z-10 inline-flex min-h-6 items-center gap-1 rounded-[12px_5px_11px_6px] border-2 border-foreground bg-foreground px-2 text-xs font-bold text-background shadow-[2px_2px_0_var(--color-shadow)]",
        className,
      )}
    >
      <Icon aria-hidden="true" strokeWidth={2.6} className="size-3.5" />
      {label}
    </span>
  );
}

/** The gold tape across a sponsor card's top left corner. */
function SponsoredRibbon() {
  return (
    <span className="pointer-events-none absolute top-2 left-2 z-10 inline-flex min-h-6 -rotate-3 items-center gap-1 rounded-[3px] border-2 border-rarity-ink bg-sponsor-gold px-2 text-xs font-bold text-rarity-ink shadow-[2px_2px_0_var(--color-shadow)]">
      <Sparkles aria-hidden="true" strokeWidth={2.6} className="size-3.5" />
      Sponsored
    </span>
  );
}

/**
 * The sticker every shop card sits on. The border is the rarity and nothing else; selection and
 * status show as the corner badge, and a sponsor item adds the Sponsored ribbon.
 */
export function ShopCardShell({
  state,
  badge = null,
  rarity,
  sponsor = false,
  className,
  children,
}: {
  state: ItemState;
  badge?: CardBadge | null;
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
        rarity && edgeClasses[rarity],
        state === "revoked" && "border-dashed",
        className,
      )}
    >
      {sponsor ? <SponsoredRibbon /> : null}
      {badge ? <StatusBadge badge={badge} /> : null}
      {children}
    </StickerCard>
  );
}

/** The badge of a cosmetic card: Trying on while it shows in Try it on, else Equipped when worn. */
function cosmeticBadge(state: ItemState, selected: boolean): CardBadge | null {
  if (selected) return "trying";
  return state === "equipped" ? "equipped" : null;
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
  /** The 2 by 2 shop tile: the same stack as a normal card with a bigger picture. */
  feature?: boolean;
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
  feature = false,
  action,
}: ItemCardProps) {
  const sponsor = item.obtain === "sponsor";
  const badge = cosmeticBadge(state, selected);
  const rarity = starter ? "starter" : item.rarity;
  // A sponsor item is never sold, so its Unobtainable tag only repeats the ribbon.
  const tags =
    sponsor && rarity === "unobtainable" ? null : (
      <span className="flex flex-wrap items-center gap-1">
        <RarityTag rarity={rarity} />
      </span>
    );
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
        badge={badge}
        rarity={rarity}
        sponsor={sponsor}
        className={cn(
          "grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-3",
          sponsor && "pt-10",
          className,
        )}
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
          {tags}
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
      badge={badge}
      rarity={rarity}
      sponsor={sponsor}
      className={cn(feature && "min-[700px]:gap-3 min-[700px]:px-4 min-[700px]:py-4", className)}
    >
      <TryOnTitle
        name={item.name}
        selected={selected}
        feature={feature}
        onTryOn={onTryOn ? () => onTryOn(item) : undefined}
        art={
          <ItemThumb
            item={item}
            className={cn(
              "h-[80%] w-auto max-w-[80%]",
              feature ? "max-h-32 min-[700px]:max-h-72" : "max-h-24",
            )}
          />
        }
      />
      {tags}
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
