"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { linkProvider } from "~/features/auth";
import {
  lookOf,
  PROFILE_KEY,
  SHOP_KEY,
  useMe,
  useProfilePort,
  useShop,
  useStatusRegion,
} from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LinkCta } from "~/shared/components/crayon/link-cta";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { statsOf, weekOf } from "../view-model";
import { RegionError } from "./async-notice";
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
      <dd className="m-0 font-pixel text-3xl leading-tight min-[700px]:text-4xl">{value}</dd>
    </StickerCard>
  );
}

const metres = (value: number) => `${value.toLocaleString("en")} m`;

/** The /profile screen over the shop and profile ports. */
export function ProfileClient() {
  const { announce, region } = useStatusRegion();
  const port = useProfilePort();
  const client = useQueryClient();
  const me = useMe();
  const { list } = useShop({ onAnnounce: announce });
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

  const refetchAll = () => {
    void client.invalidateQueries({ queryKey: PROFILE_KEY });
    void client.invalidateQueries({ queryKey: SHOP_KEY });
    void client.invalidateQueries({ queryKey: ["profile"] });
  };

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
        { label: "Total depth", value: metres(stats.totalDepth) },
        { label: "Best dig", value: metres(stats.bestDepth) },
        { label: "Points", value: shop ? shop.balance.toLocaleString("en") : "..." },
        ...(profile?.linked ? [{ label: "Multiplayer wins", value: String(stats.wins) }] : []),
      ]
    : null;

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col px-2.5 pt-2 pb-8 min-[700px]:min-h-[calc(100dvh-72px)] min-[700px]:px-6">
      {region}
      <div className="flex flex-col gap-3 min-[700px]:grid min-[700px]:grid-cols-[minmax(0,360px)_minmax(0,1fr)] min-[700px]:flex-1 min-[700px]:items-stretch min-[700px]:gap-5 min-[1100px]:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {profile ? (
          <ProfileCard profile={profile} look={lookOf(shop?.catalogue ?? [], profile.equipped)} />
        ) : (
          <ProfileSkeleton />
        )}
        <div className="flex min-w-0 flex-col gap-4">
          {tiles ? (
            <dl className="m-0 grid grid-cols-2 gap-3 min-[700px]:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] min-[700px]:gap-3.5">
              {tiles.map((tile) => (
                <Stat key={tile.label} label={tile.label} value={tile.value} />
              ))}
            </dl>
          ) : history.isError ? null : (
            <Skeleton className="h-24 w-full" />
          )}
          {history.isError ? (
            <RegionError message="Your digs did not load." onRetry={() => void history.refetch()} />
          ) : history.data ? (
            <WeekChart bars={weekOf(history.data)} />
          ) : (
            <Skeleton className="h-72 w-full" />
          )}
          {profile ? (
            profile.linked ? (
              <StickerCard variant="dashed" className="py-3">
                <p className="m-0 text-sm">
                  <b>Wins are saved.</b> Rooms count a win when you are the last one with hearts.
                </p>
              </StickerCard>
            ) : (
              <LinkCta
                link={linkProvider}
                onLinked={refetchAll}
                note="Room wins are not stored for guests."
              />
            )
          ) : null}
        </div>
      </div>
    </main>
  );
}
