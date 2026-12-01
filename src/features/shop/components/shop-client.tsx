"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Chip } from "~/shared/components/crayon/chip";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { RedeemDialog } from "~/shared/components/crayon/redeem-dialog";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import type { Cosmetic, CosmeticKind } from "../ports";
import { appCodeOf } from "../ports";
import { redeemErrorMessage, useMe, useShop } from "../use-shop";
import {
  equippedOf,
  type ItemAction,
  itemAction,
  itemState,
  KIND_LABEL,
  lookOf,
  pointsShort,
} from "../view-model";
import { sceneOf } from "./cosmetic-scene";
import { ItemCard } from "./item-card";
import { LinkDialog } from "./link-dialog";
import { SponsorCard } from "./sponsor-card";
import { useStatusRegion } from "./status-region";
import { BuyBar, TryItOn } from "./try-it-on";

const KINDS: readonly CosmeticKind[] = ["tool", "character", "pen", "frame"];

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

/** The /shop screen: the Try it on preview, one kind of item at a time, the sponsor gifts and the phone buy bar. */
export function ShopClient({ resumeRedeemId = null }: { resumeRedeemId?: string | null }) {
  const { announce, region } = useStatusRegion();
  const { list, buy, equip } = useShop({ onAnnounce: announce });
  const me = useMe();
  const [confirming, setConfirming] = useState<Cosmetic | null>(null);
  const [linking, setLinking] = useState<Cosmetic | null>(null);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const redeemKey = useRef<string>("");
  const [tab, setTab] = useState<CosmeticKind>("tool");
  const [picked, setPicked] = useState<Partial<Record<CosmeticKind, string>>>({});

  const data = list.data;
  const isLinked = me.data?.linked ?? false;

  // Back from the link redirect: reopen the confirm dialog for the item the guest chose.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !resumeRedeemId || !data || !isLinked) return;
    const item = data.catalogue.find((entry) => entry.id === resumeRedeemId);
    resumed.current = true;
    if (item && !data.inventory.some((entry) => entry.cosmeticId === item.id)) {
      redeemKey.current = crypto.randomUUID();
      setConfirming(item);
    }
  }, [resumeRedeemId, data, isLinked]);

  // One idempotency key per open dialog: a retry reuses it, a reopen makes a new one.
  const openRedeem = (item: Cosmetic) => {
    redeemKey.current = crypto.randomUUID();
    setRedeemError(null);
    setConfirming(item);
  };

  const onRedeem = (item: Cosmetic) => {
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
    openRedeem(item);
  };

  const onConfirm = (item: Cosmetic) => {
    setRedeemError(null);
    buy.mutate(
      { cosmeticId: item.id, idempotencyKey: redeemKey.current, name: item.name },
      {
        onSuccess: () => setConfirming(null),
        onError: (error) => {
          const code = appCodeOf(error);
          if (code === "link_required") {
            setConfirming(null);
            setLinking(item);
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
        },
      },
    );
  };

  const catalogue = data?.catalogue ?? [];
  const inventory = data?.inventory ?? [];
  const equipped = equippedOf(inventory, catalogue);
  const context = {
    inventory,
    equipped,
    balance: data?.balance ?? 0,
    isLinked,
    today: new Date().toISOString().slice(0, 10),
  };
  const shown = catalogue.filter((item) => item.kind === tab && item.sponsorTier === null);
  const selected =
    shown.find((item) => item.id === picked[tab]) ??
    shown.find((item) => item.id === equipped[tab]) ??
    shown[0] ??
    null;
  const selectedState = selected ? itemState(selected, context) : null;
  const selectedAction =
    selected && selectedState ? itemAction(selected, selectedState, context.balance) : null;
  const scene = sceneOf(lookOf(catalogue, equipped, selected));
  const starters = new Set(
    inventory.filter((entry) => entry.source === "starter").map((entry) => entry.cosmeticId),
  );

  const onSponsor = (item: Cosmetic) => {
    const message = isLinked
      ? `Sponsor checkout for ${item.name} is not open yet.`
      : "Link an account first. Sponsor gifts stay with your account.";
    toast(message);
    announce(message);
  };

  const onAct = (item: Cosmetic, action: ItemAction) => {
    if (action.kind === "redeem" || action.kind === "short") onRedeem(item);
    else if (action.kind === "equip") equip.mutate({ cosmeticId: item.id, name: item.name });
    else if (action.kind === "sponsor") onSponsor(item);
  };
  const equipPending = equip.isPending && equip.variables?.cosmeticId === selected?.id;

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col px-2.5 pt-2 pb-32 min-[700px]:px-6 min-[700px]:pb-8">
      {region}
      <div className="flex flex-col gap-3 min-[700px]:grid min-[700px]:grid-cols-[280px_minmax(0,1fr)] min-[700px]:items-start min-[700px]:gap-5 min-[1100px]:grid-cols-[340px_minmax(0,1fr)]">
        {selected && selectedAction ? (
          <TryItOn
            item={selected}
            action={selectedAction}
            pending={equipPending}
            onAct={onAct}
            look={scene.look}
            lookLabel={scene.label}
          />
        ) : (
          <span className="hidden min-[700px]:block" />
        )}
        <div className="min-w-0">
          <div className="mb-3.5 flex flex-wrap items-center gap-3">
            <h1 className="m-0 font-heading text-5xl leading-none">Shop</h1>
            <span className="grow" />
            <p className="m-0 font-pixel text-xl">
              You have{" "}
              <b data-testid="balance">{data ? data.balance.toLocaleString("en") : "..."}</b> pts
            </p>
          </div>
          <fieldset className="m-0 mb-3.5 flex min-w-0 flex-wrap gap-2.5 border-0 p-0">
            <legend className="sr-only">Category</legend>
            {KINDS.map((kind) => (
              <Chip key={kind} selected={tab === kind} onSelectedChange={() => setTab(kind)}>
                {KIND_LABEL[kind]}
              </Chip>
            ))}
          </fieldset>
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
          <h2 id="shop-kind" className="sr-only">
            {KIND_LABEL[tab]}
          </h2>
          {shown.length > 0 ? (
            <ul
              aria-labelledby="shop-kind"
              className="m-0 grid list-none grid-cols-2 gap-3 p-0 min-[700px]:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] min-[700px]:gap-4"
            >
              {shown.map((item) => (
                <li key={item.id} className="min-w-0">
                  <ItemCard
                    item={item}
                    state={itemState(item, context)}
                    balance={context.balance}
                    starter={starters.has(item.id)}
                    selected={item.id === selected?.id}
                    pending={equip.isPending && equip.variables?.cosmeticId === item.id}
                    onTryOn={(next) => setPicked((prev) => ({ ...prev, [tab]: next.id }))}
                    onAct={onAct}
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {data ? (
            <SponsorCard
              gifts={data.catalogue.filter((item) => item.sponsorTier !== null)}
              onSponsor={onSponsor}
            />
          ) : null}
        </div>
      </div>
      {selected && selectedAction ? (
        <BuyBar item={selected} action={selectedAction} pending={equipPending} onAct={onAct} />
      ) : null}
      <RedeemDialog
        open={confirming !== null}
        reward={confirming?.name ?? ""}
        detail={confirming?.description ?? ""}
        cost={{ kind: "points", price: confirming?.pricePoints ?? 0 }}
        balance={data?.balance ?? 0}
        status={buy.isPending ? "pending" : redeemError ? "error" : "idle"}
        error={redeemError ?? undefined}
        onRedeem={() => (confirming ? onConfirm(confirming) : undefined)}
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
