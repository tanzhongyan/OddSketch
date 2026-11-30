"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { linkProvider } from "~/features/auth";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import type { Cosmetic } from "../ports";
import { appCodeOf } from "../ports";
import { buyErrorMessage, PROFILE_KEY, useMe, useShop } from "../use-shop";
import { equippedOf, groupByKind, pointsShort } from "../view-model";
import { BalancePill } from "./balance-pill";
import { BuyDialog } from "./buy-dialog";
import { LinkDialog } from "./link-dialog";
import { ShopSection } from "./shop-section";
import { useStatusRegion } from "./status-region";

const SKELETON_IDS = ["a", "b", "c", "d", "e", "f"];

export function ShopSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the shop"
      className="grid grid-cols-2 gap-4 min-[700px]:grid-cols-3"
    >
      {SKELETON_IDS.map((id) => (
        <Skeleton key={id} className="h-64 rounded-[18px_24px_16px_22px]" />
      ))}
    </div>
  );
}

/** The /shop screen: header, balance and one section per kind, over the shop port. */
export function ShopClient({ resumeBuyId = null }: { resumeBuyId?: string | null }) {
  const { announce, region } = useStatusRegion();
  const { list, buy, equip } = useShop({ onAnnounce: announce });
  const me = useMe();
  const client = useQueryClient();
  const [confirming, setConfirming] = useState<Cosmetic | null>(null);
  const [linking, setLinking] = useState<Cosmetic | null>(null);
  const [buyError, setBuyError] = useState<string | null>(null);

  const data = list.data;
  const isLinked = me.data?.linked ?? false;

  // Back from the link redirect: reopen the confirm dialog for the item the guest chose.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !resumeBuyId || !data || !isLinked) return;
    const item = data.catalogue.find((entry) => entry.id === resumeBuyId);
    resumed.current = true;
    if (item && !data.inventory.some((entry) => entry.cosmeticId === item.id)) setConfirming(item);
  }, [resumeBuyId, data, isLinked]);

  const onBuy = (item: Cosmetic) => {
    if (!data || item.pricePoints === null) return;
    if (!isLinked) {
      setLinking(item);
      return;
    }
    const short = pointsShort(item.pricePoints, data.balance);
    if (short > 0) {
      announce(`Need ${short} more points`);
      return;
    }
    setBuyError(null);
    setConfirming(item);
  };

  const onConfirm = (item: Cosmetic, idempotencyKey: string) => {
    setBuyError(null);
    buy.mutate(
      { cosmeticId: item.id, idempotencyKey, name: item.name },
      {
        onSuccess: () => setConfirming(null),
        onError: (error) => {
          const code = appCodeOf(error);
          if (code === "link_required") {
            setConfirming(null);
            setLinking(item);
            return;
          }
          const message = buyErrorMessage(error);
          if (code) {
            toast.error(message);
            setConfirming(null);
          } else {
            setBuyError(message);
          }
          announce(message);
        },
      },
    );
  };

  const onLinked = () => {
    const item = linking;
    void client.invalidateQueries({ queryKey: PROFILE_KEY }).then(() => {
      setLinking(null);
      if (item) setConfirming(item);
    });
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-3 py-4 min-[700px]:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ModeHeader
          mode="daily"
          title="Shop"
          line="Spend points on looks. Nothing here changes your score."
          backHref="/"
          backLabel="Home"
          className="min-w-0 flex-1 p-0"
        />
        <BalancePill balance={data?.balance ?? null} />
      </div>
      {region}
      {list.isPending ? <ShopSkeleton /> : null}
      {list.isError ? (
        <StickerCard role="alert" className="max-w-md gap-3 py-4">
          <h2 className="m-0 font-heading text-3xl">The shop did not load</h2>
          <p className="m-0">Check your connection, then try again.</p>
          <CrayonButton tone="daily" onClick={() => void list.refetch()} className="self-start">
            Retry
          </CrayonButton>
        </StickerCard>
      ) : null}
      {data && data.catalogue.length === 0 ? (
        <StickerCard className="max-w-md gap-2 py-4">
          <h2 className="m-0 font-heading text-3xl">Nothing for sale yet</h2>
          <p className="m-0">New cosmetics are on the way.</p>
        </StickerCard>
      ) : null}
      {data
        ? groupByKind(data.catalogue).map((group) => (
            <ShopSection
              key={group.kind}
              kind={group.kind}
              items={group.items}
              context={{
                inventory: data.inventory,
                equipped: equippedOf(data.inventory, data.catalogue),
                balance: data.balance,
                isLinked,
              }}
              onBuy={onBuy}
              onEquip={(item) => equip.mutate({ cosmeticId: item.id, name: item.name })}
              equipPendingId={equip.isPending ? (equip.variables?.cosmeticId ?? null) : null}
            />
          ))
        : null}
      <BuyDialog
        item={confirming}
        balance={data?.balance ?? 0}
        pending={buy.isPending}
        error={buyError}
        onConfirm={onConfirm}
        onClose={() => setConfirming(null)}
      />
      <LinkDialog
        open={linking !== null}
        onClose={() => setLinking(null)}
        link={(provider) =>
          linkProvider(provider, {
            redirectTo: `${window.location.origin}/shop${linking ? `?buy=${encodeURIComponent(linking.id)}` : ""}`,
          })
        }
        onLinked={onLinked}
      />
    </main>
  );
}
