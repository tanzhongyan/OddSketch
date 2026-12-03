"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { RedeemDialog } from "~/shared/components/crayon/redeem-dialog";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import {
  DEFAULT_FILTERS,
  type ShopFilters as Filters,
  filterItems,
  filtersToSearch,
  parseFilters,
  type ShopSort,
  sortShop,
} from "../filters";
import { appCodeOf } from "../ports";
import { redeemErrorMessage, useMe, useShop } from "../use-shop";
import {
  cosmeticEntry,
  equippedOf,
  type ItemAction,
  itemAction,
  itemState,
  KIND_LABEL,
  lookOf,
  offerEntry,
  pointsShort,
  type ShopEntry,
  sortItems,
} from "../view-model";
import { sceneOf } from "./cosmetic-scene";
import { ItemCard } from "./item-card";
import { LinkDialog } from "./link-dialog";
import { OfferCard } from "./offer-card";
import { ShopFilters } from "./shop-filters";
import { useStatusRegion } from "./status-region";
import { TryItOn } from "./try-it-on";

const SKELETON_IDS = ["a", "b", "c", "d", "e", "f"];

export function ShopSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the shop"
      className="grid grid-cols-2 gap-3 min-[700px]:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] min-[700px]:gap-4"
    >
      {SKELETON_IDS.map((id) => (
        <Skeleton key={id} className="h-64 rounded-[18px_24px_16px_22px]" />
      ))}
    </div>
  );
}

/** Kind order of the filter bar: Tools first, so an equipped tool wins over starter characters. */
const OPENING_KIND_ORDER = ["tool", "character", "pen", "frame"] as const;

/**
 * The card Try it on opens on before anyone taps one: the equipped item of the first kind in
 * OPENING_KIND_ORDER that is shown, else the first shown card. `shown` already has the kind filter
 * applied, so an equipped pen only wins while Pens is on.
 */
export function openingEntry(
  shown: readonly ShopEntry[],
  equipped: ReturnType<typeof equippedOf>,
): ShopEntry | undefined {
  for (const kind of OPENING_KIND_ORDER) {
    const id = equipped[kind];
    const entry = shown.find((e) => e.type === "cosmetic" && e.item.id === id);
    if (entry) return entry;
  }
  return shown[0];
}

type ShopSection = { key: string; label: string; entries: ShopEntry[] };

/**
 * The grid's sections. Item type sort gives one section per kind, headed by its name. The other
 * sorts give one unheaded section, so sponsor and regular items sit in a single continuous grid.
 */
function shopSections(entries: ShopEntry[], sort: ShopSort): ShopSection[] {
  if (entries.length === 0) return [];
  if (sort !== "type") return [{ key: "all", label: "", entries }];
  const sections: ShopSection[] = [];
  for (const entry of entries) {
    const kind = entry.type === "offer" ? "power-up" : entry.item.kind;
    const last = sections.at(-1);
    if (last?.key === kind) last.entries.push(entry);
    else
      sections.push({
        key: kind,
        label: entry.type === "offer" ? "Power-ups" : KIND_LABEL[entry.item.kind],
        entries: [entry],
      });
  }
  return sections;
}

/** A group's sponsor items and the rest, each keeping the order sortShop gave it. */
export function splitSponsor(entries: ShopEntry[]): {
  sponsor: ShopEntry[];
  rest: ShopEntry[];
} {
  const sponsor: ShopEntry[] = [];
  const rest: ShopEntry[] = [];
  for (const entry of entries) {
    if (entry.type === "cosmetic" && entry.item.obtain === "sponsor") sponsor.push(entry);
    else rest.push(entry);
  }
  return { sponsor, rest };
}

function mergeFilterSearch(current: string, next: Filters): string {
  const merged = new URLSearchParams(current);
  merged.delete("kind");
  merged.delete("rarity");
  merged.delete("sort");
  const filterPart = filtersToSearch(next);
  if (filterPart) {
    for (const [key, value] of new URLSearchParams(filterPart.slice(1))) {
      merged.set(key, value);
    }
  }
  const serialized = merged.toString();
  return serialized ? `?${serialized}` : "";
}

function entryName(entry: ShopEntry): string {
  return entry.type === "cosmetic" ? entry.item.name : entry.offer.name;
}

function entryDetail(entry: ShopEntry): string {
  return entry.type === "cosmetic" ? entry.item.description : entry.offer.effect;
}

function entryPrice(entry: ShopEntry): number | null {
  return entry.type === "cosmetic" ? entry.item.pricePoints : entry.offer.pricePoints;
}

/** The /shop screen: All cosmetics and power-up Offers with URL-synced filters and Try it on. */
export function ShopClient({
  resumeRedeemId = null,
  initialFilters,
}: {
  resumeRedeemId?: string | null;
  /** Used by stories to open with preset filters without mutating browser history. */
  initialFilters?: Filters;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchString = searchParams?.toString() ?? "";

  const { announce, region } = useStatusRegion();
  const { list, powerUps, buy, redeemPowerUp, equip } = useShop({ onAnnounce: announce });
  const me = useMe();

  const [filters, setFilters] = useState<Filters>(
    () => initialFilters ?? parseFilters(new URLSearchParams(searchString)),
  );
  const [confirming, setConfirming] = useState<ShopEntry | null>(null);
  const [linking, setLinking] = useState<ShopEntry | null>(null);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const redeemKey = useRef<string>("");
  const [pickedKey, setPickedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialFilters) return;
    setFilters(parseFilters(new URLSearchParams(searchString)));
  }, [initialFilters, searchString]);

  const updateFilters = (next: Filters) => {
    setFilters(next);
    if (!initialFilters && pathname) {
      const nextSearch = mergeFilterSearch(searchString, next);
      router.replace(`${pathname}${nextSearch}`, { scroll: false });
    }
  };

  const data = list.data;
  const offersData = powerUps.data;
  const isLinked = me.data?.linked ?? false;
  const balance = data?.balance ?? offersData?.balance ?? 0;

  const catalogue = data?.catalogue ?? [];
  const inventory = data?.inventory ?? [];
  const offers = offersData?.powerUps ?? [];

  const allEntries = useMemo(
    () => sortItems([...catalogue.map(cosmeticEntry), ...offers.map(offerEntry)]),
    [catalogue, offers],
  );

  // Back from the link redirect: reopen the confirm dialog for the item the guest chose.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !resumeRedeemId || !data || !isLinked) return;
    const match = allEntries.find((entry) => entry.id === resumeRedeemId);
    if (!match) return;
    resumed.current = true;
    const alreadyOwned =
      match.type === "cosmetic" && inventory.some((entry) => entry.cosmeticId === match.id);
    if (!alreadyOwned) {
      redeemKey.current = crypto.randomUUID();
      setConfirming(match);
    }
  }, [resumeRedeemId, data, isLinked, allEntries, inventory]);

  const openRedeem = (entry: ShopEntry) => {
    redeemKey.current = crypto.randomUUID();
    setRedeemError(null);
    setConfirming(entry);
  };

  const handleRedeem = (entry: ShopEntry) => {
    const price = entryPrice(entry);
    if (price === null) return;
    if (!isLinked) {
      setLinking(entry);
      return;
    }
    const short = pointsShort(price, balance);
    if (short > 0) {
      announce(`Need ${short} more points`);
      return;
    }
    openRedeem(entry);
  };

  const handleRedeemError = (entry: ShopEntry, error: unknown) => {
    const code = appCodeOf(error);
    if (code === "link_required") {
      setConfirming(null);
      setLinking(entry);
      return;
    }
    const message = redeemErrorMessage(error);
    if (code) {
      toast.error(message);
      setConfirming(null);
    } else {
      setRedeemError(message);
    }
    announce(message);
  };

  const handleConfirm = (entry: ShopEntry) => {
    setRedeemError(null);
    if (entry.type === "cosmetic") {
      buy.mutate(
        { cosmeticId: entry.item.id, idempotencyKey: redeemKey.current, name: entry.item.name },
        {
          onSuccess: () => setConfirming(null),
          onError: (error) => handleRedeemError(entry, error),
        },
      );
      return;
    }
    redeemPowerUp.mutate(
      { powerUpId: entry.offer.id, idempotencyKey: redeemKey.current, name: entry.offer.name },
      {
        onSuccess: () => setConfirming(null),
        onError: (error) => handleRedeemError(entry, error),
      },
    );
  };

  const equipped = equippedOf(inventory, catalogue);
  const context = {
    inventory,
    equipped,
    balance,
    isLinked,
    today: new Date().toISOString().slice(0, 10),
  };

  const shown = useMemo(() => filterItems(allEntries, filters), [allEntries, filters]);
  const keyOf = (entry: ShopEntry) => `${entry.type}:${entry.id}`;
  const selectedEntry =
    shown.find((entry) => keyOf(entry) === pickedKey) ??
    allEntries.find((entry) => keyOf(entry) === pickedKey) ??
    openingEntry(shown, equipped) ??
    null;

  const selectedState = selectedEntry
    ? itemState(
        selectedEntry.type === "cosmetic" ? selectedEntry.item : selectedEntry.offer,
        context,
      )
    : null;
  const selectedAction =
    selectedEntry && selectedState
      ? itemAction(
          selectedEntry.type === "cosmetic" ? selectedEntry.item : selectedEntry.offer,
          selectedState,
          context.balance,
        )
      : null;

  const scene =
    selectedEntry?.type === "cosmetic"
      ? sceneOf(lookOf(catalogue, equipped, selectedEntry.item))
      : null;

  const starters = new Set(
    inventory.filter((entry) => entry.source === "starter").map((entry) => entry.cosmeticId),
  );
  const groups = useMemo(() => {
    const starterIds = new Set(
      inventory.filter((entry) => entry.source === "starter").map((entry) => entry.cosmeticId),
    );
    return shopSections(sortShop(shown, filters.sort, starterIds), filters.sort);
  }, [shown, filters.sort, inventory]);

  const onActEntry = (entry: ShopEntry, action: ItemAction) => {
    if (action.kind === "redeem" || action.kind === "short") handleRedeem(entry);
    else if (action.kind === "equip" && entry.type === "cosmetic") {
      equip.mutate({ cosmeticId: entry.item.id, name: entry.item.name });
    }
  };

  const equipPendingSelected =
    selectedEntry?.type === "cosmetic" &&
    equip.isPending &&
    equip.variables?.cosmeticId === selectedEntry.item.id;
  const redeemPending = buy.isPending || redeemPowerUp.isPending;
  const hasAnything = allEntries.length > 0;
  const isEmptyCatalogue = !list.isPending && !list.isError && !hasAnything;
  const isEmptyFilter = !list.isPending && hasAnything && shown.length === 0;

  const renderEntry = (entry: ShopEntry) => {
    const entryKey = keyOf(entry);
    const selected = selectedEntry ? keyOf(selectedEntry) === entryKey : false;
    if (entry.type === "offer") {
      return (
        <li key={entryKey} className="min-w-0">
          <OfferCard
            offer={entry.offer}
            state={itemState(entry.offer, context)}
            balance={context.balance}
            selected={selected}
            onTryOn={() => setPickedKey(entryKey)}
            onAct={(_offer, action) => onActEntry(entry, action)}
          />
        </li>
      );
    }
    const sponsor = entry.item.obtain === "sponsor";
    return (
      <li key={entryKey} className="min-w-0">
        <ItemCard
          wide={sponsor}
          item={entry.item}
          state={itemState(entry.item, context)}
          balance={context.balance}
          starter={starters.has(entry.item.id)}
          selected={selected}
          pending={equip.isPending && equip.variables?.cosmeticId === entry.item.id}
          onTryOn={() => setPickedKey(entryKey)}
          onAct={(_item, action) => onActEntry(entry, action)}
        />
      </li>
    );
  };

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col px-2.5 pt-2 pb-24 min-[700px]:px-6 min-[700px]:pb-8">
      {region}
      <div className="flex flex-col gap-3 min-[700px]:grid min-[700px]:grid-cols-[280px_minmax(0,1fr)] min-[700px]:items-start min-[700px]:gap-5 min-[1100px]:grid-cols-[340px_minmax(0,1fr)]">
        {selectedEntry && selectedAction ? (
          <TryItOn
            entry={selectedEntry}
            action={selectedAction}
            pending={equipPendingSelected}
            onAct={onActEntry}
            look={scene?.look}
            lookLabel={scene?.label}
          />
        ) : (
          <span className="hidden min-[700px]:block" />
        )}
        <div className="min-w-0">
          <div className="mb-3.5 flex flex-wrap items-center gap-3">
            <h1 className="m-0 font-heading text-5xl leading-none">Shop</h1>
            <span className="grow" />
            {list.isError && powerUps.isError ? null : (
              <p className="m-0 font-pixel text-xl">
                You have{" "}
                <b data-testid="balance">
                  {data || offersData ? balance.toLocaleString("en") : "..."}
                </b>{" "}
                pts
              </p>
            )}
          </div>
          <div className="mb-4">
            <ShopFilters filters={filters} onChange={updateFilters} />
          </div>
          {list.isPending ? <ShopSkeleton /> : null}
          {list.isError ? (
            <StickerCard role="alert" className="mb-4 max-w-md gap-3 py-4">
              <h2 className="m-0 font-heading text-3xl">The shop did not load</h2>
              <p className="m-0">Check your connection, then try again.</p>
              <CrayonButton tone="daily" onClick={() => void list.refetch()} className="self-start">
                Retry
              </CrayonButton>
            </StickerCard>
          ) : null}
          {powerUps.isError && !list.isError ? (
            <StickerCard role="alert" className="mb-4 max-w-md gap-2 py-3">
              <p className="m-0 font-bold">Power-ups did not load.</p>
              <CrayonButton
                tone="secondary"
                onClick={() => void powerUps.refetch()}
                className="min-h-11 self-start text-xl"
              >
                Retry
              </CrayonButton>
            </StickerCard>
          ) : null}
          {isEmptyCatalogue ? (
            <StickerCard className="max-w-md gap-2 py-4">
              <h2 className="m-0 font-heading text-3xl">Nothing for sale yet</h2>
              <p className="m-0">New cosmetics are on the way.</p>
            </StickerCard>
          ) : null}
          {isEmptyFilter ? (
            <StickerCard className="max-w-md gap-3 py-4">
              <h2 className="m-0 font-heading text-3xl">Nothing here. Try another filter.</h2>
              <CrayonButton
                tone="daily"
                onClick={() => updateFilters(DEFAULT_FILTERS)}
                className="self-start"
              >
                Clear filters
              </CrayonButton>
            </StickerCard>
          ) : null}
          <h2 id="shop-grid-heading" className="sr-only">
            Shop items
          </h2>
          {groups.map((group, index) => {
            const { sponsor, rest } = splitSponsor(group.entries);
            return (
              <section
                key={group.key}
                aria-labelledby={group.label ? `shop-group-${group.key}` : "shop-grid-heading"}
                className={cn(index > 0 && "mt-6 border-t-2 border-dashed border-border pt-4")}
              >
                {group.label ? (
                  <h3
                    id={`shop-group-${group.key}`}
                    className="mb-3 font-heading text-3xl leading-none"
                  >
                    {group.label}
                  </h3>
                ) : null}
                {sponsor.length > 0 ? (
                  <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 min-[700px]:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] min-[700px]:gap-4">
                    {sponsor.map(renderEntry)}
                  </ul>
                ) : null}
                {rest.length > 0 ? (
                  <ul
                    className={cn(
                      "m-0 grid list-none grid-flow-dense grid-cols-2 gap-3 p-0 min-[700px]:grid-cols-[repeat(auto-fill,minmax(140px,1fr))] min-[700px]:gap-4",
                      sponsor.length > 0 && "mt-3 min-[700px]:mt-4",
                    )}
                  >
                    {rest.map(renderEntry)}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
      <RedeemDialog
        open={confirming !== null}
        reward={confirming ? entryName(confirming) : ""}
        detail={confirming ? entryDetail(confirming) : ""}
        cost={{ kind: "points", price: confirming ? (entryPrice(confirming) ?? 0) : 0 }}
        balance={balance}
        status={redeemPending ? "pending" : redeemError ? "error" : "idle"}
        error={redeemError ?? undefined}
        onRedeem={() => (confirming ? handleConfirm(confirming) : undefined)}
        onCancel={() => setConfirming(null)}
      />
      <LinkDialog
        open={linking !== null}
        onClose={() => setLinking(null)}
        redirectTo={() =>
          `${window.location.origin}/shop${linking ? `?redeem=${encodeURIComponent(linking.id)}` : ""}`
        }
      />
    </main>
  );
}
