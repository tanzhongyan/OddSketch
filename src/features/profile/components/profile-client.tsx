"use client";

import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  type CosmeticKind,
  equippedOf,
  lookOf,
  renameErrorMessage,
  useMe,
  useProfilePort,
  useRename,
  useShop,
  useStatusRegion,
} from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { historyRows, pickerOf, slotsOf, statsOf, weekOf } from "../view-model";
import { RegionError } from "./async-notice";
import { CosmeticPicker } from "./cosmetic-picker";
import { EditNameDialog } from "./edit-name-dialog";
import { InventoryGrid } from "./inventory-grid";
import { PowerUpStock } from "./power-up-stock";
import { ProfileCard } from "./profile-card";
import { WeekChart } from "./week-chart";

const HISTORY_LIMIT = 30;

export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading your profile" className="flex flex-col gap-4">
      <Skeleton className="h-96 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <StickerCard className="gap-0.5 px-3.5 py-2.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="m-0 font-pixel text-2xl leading-tight whitespace-nowrap min-[700px]:text-3xl">
        {value}
      </dd>
    </StickerCard>
  );
}

const metres = (value: number) => `${value.toLocaleString("en")} m`;

/** The /profile screen over the shop and profile ports. */
export function ProfileClient() {
  const { announce, region } = useStatusRegion();
  const port = useProfilePort();
  const me = useMe();
  const { list, powerUps, equip } = useShop({ onAnnounce: announce });
  const [pickerKind, setPickerKind] = useState<CosmeticKind | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const rename = useRename();
  const [renaming, setRenaming] = useState(false);
  const renameOpenerRef = useRef<HTMLElement | null>(null);
  const history = useQuery({
    queryKey: ["profile", "history", HISTORY_LIMIT],
    queryFn: () => port.history(HISTORY_LIMIT),
    retry: 1,
  });
  const streak = useQuery({
    queryKey: ["profile", "streak"],
    queryFn: () => port.streak(),
    retry: 1,
  });

  const profile = me.data;
  const shop = list.data;

  if (me.isError) {
    return (
      <main className="mx-auto flex w-full max-w-5xl flex-col px-3 py-6 min-[700px]:px-6">
        <StickerCard role="alert" className="max-w-md gap-3 py-4">
          <h1 className="m-0 font-heading text-3xl">Your profile did not load</h1>
          <p className="m-0">Check your connection, then try again.</p>
          <CrayonButton tone="daily" onClick={() => void me.refetch()} className="self-start">
            Retry
          </CrayonButton>
        </StickerCard>
      </main>
    );
  }

  const equipped = shop ? equippedOf(shop.inventory, shop.catalogue) : (profile?.equipped ?? {});
  const slots = shop ? slotsOf(shop.catalogue, shop.inventory, equipped) : [];
  const picker =
    shop && pickerKind
      ? pickerOf(
          pickerKind,
          shop.catalogue,
          shop.inventory,
          equipped,
          new Date().toISOString().slice(0, 10),
        )
      : { owned: [], locked: [] };
  const stats = profile && history.data ? statsOf(history.data, profile) : null;
  const tiles = stats
    ? [
        {
          label: "Daily streak",
          value:
            streak.data === undefined
              ? "..."
              : `${streak.data} ${streak.data === 1 ? "day" : "days"}`,
        },
        { label: "Days played", value: String(stats.daysPlayed) },
        { label: "Total depth", value: metres(stats.totalDepth) },
        { label: "Best dig", value: metres(stats.bestDepth) },
        { label: "Points", value: shop ? shop.balance.toLocaleString("en") : "..." },
        ...(profile?.linked
          ? [
              { label: "Multiplayer wins", value: String(stats.wins) },
              { label: "Room matches", value: String(stats.matches) },
            ]
          : []),
      ]
    : null;

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col px-2.5 pt-2 pb-24 min-[700px]:min-h-[calc(100dvh-72px)] min-[700px]:px-6 min-[700px]:pb-8">
      {region}
      <div className="flex flex-col gap-3 min-[700px]:grid min-[700px]:grid-cols-[minmax(0,360px)_minmax(0,1fr)] min-[700px]:flex-1 min-[700px]:items-start min-[700px]:gap-5 min-[1100px]:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3 min-[700px]:sticky min-[700px]:top-2">
          {profile ? (
            <ProfileCard
              profile={profile}
              look={lookOf(shop?.catalogue ?? [], equipped)}
              onEditName={(opener) => {
                renameOpenerRef.current = opener;
                rename.reset();
                setRenaming(true);
              }}
            />
          ) : (
            <ProfileSkeleton />
          )}
          {profile ? (
            <EditNameDialog
              open={renaming}
              currentName={profile.handle}
              pending={rename.isPending}
              serverError={rename.isError ? renameErrorMessage(rename.error) : null}
              finalFocus={renameOpenerRef}
              onClose={() => setRenaming(false)}
              onSave={(name) =>
                rename.mutate(name, {
                  onSuccess: ({ handle }) => {
                    setRenaming(false);
                    announce(`Name changed to ${handle}`);
                  },
                })
              }
            />
          ) : null}
          {profile ? (
            profile.linked ? (
              <StickerCard variant="dashed" className="py-3">
                <p className="m-0 text-sm">
                  <b>Wins are saved.</b> Rooms count a win when you are the last one with hearts.
                </p>
              </StickerCard>
            ) : (
              <StickerCard variant="dashed" className="gap-1 py-3">
                <p className="m-0">
                  You are playing as a guest. Sign in at the top right to keep your points,
                  cosmetics and streak.
                </p>
                <p className="m-0 text-sm text-muted-foreground">
                  Room wins are not stored for guests.
                </p>
              </StickerCard>
            )
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {tiles ? (
            <dl className="m-0 grid grid-cols-2 gap-3 min-[700px]:grid-cols-[repeat(auto-fit,minmax(160px,1fr))] min-[700px]:gap-3.5">
              {tiles.map((tile) => (
                <Stat key={tile.label} label={tile.label} value={tile.value} />
              ))}
            </dl>
          ) : history.isError ? null : (
            <Skeleton className="h-24 w-full" />
          )}

          {powerUps.isError ? (
            <RegionError
              message="Your power-ups did not load."
              onRetry={() => void powerUps.refetch()}
            />
          ) : powerUps.data ? (
            <PowerUpStock offers={powerUps.data.powerUps} />
          ) : (
            <Skeleton className="h-28 w-full" />
          )}

          {history.isError ? (
            <RegionError message="Your digs did not load." onRetry={() => void history.refetch()} />
          ) : history.data ? (
            <WeekChart bars={weekOf(history.data)} rows={historyRows(history.data)} />
          ) : (
            <Skeleton className="h-72 w-full" />
          )}

          {list.isError ? (
            <RegionError
              message="Your cosmetics did not load."
              onRetry={() => void list.refetch()}
            />
          ) : shop ? (
            <>
              <InventoryGrid
                slots={slots}
                onOpen={(kind, opener) => {
                  openerRef.current = opener;
                  setPickerKind(kind);
                }}
              />
              <CosmeticPicker
                kind={pickerKind ?? "tool"}
                open={pickerKind !== null}
                onOpenChange={(open) => {
                  if (!open) setPickerKind(null);
                }}
                returnFocusTo={openerRef}
                tiles={picker}
                pendingId={equip.isPending ? (equip.variables?.cosmeticId ?? null) : null}
                onEquip={(item) => equip.mutate({ cosmeticId: item.id, name: item.name })}
              />
            </>
          ) : (
            <Skeleton className="h-64 w-full" />
          )}
        </div>
      </div>
    </main>
  );
}
