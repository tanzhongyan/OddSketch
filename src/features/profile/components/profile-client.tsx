"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { linkProvider } from "~/features/auth";
import {
  type Cosmetic,
  PROFILE_KEY,
  SHOP_KEY,
  useMe,
  useProfilePort,
  useShop,
  useStatusRegion,
} from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { LinkCta } from "~/shared/components/crayon/link-cta";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { statsOf } from "../view-model";
import { HistoryList } from "./history-list";
import { InventoryGrid } from "./inventory-grid";
import { ProfileCard } from "./profile-card";
import { StatsGrid } from "./stats-grid";

const HISTORY_LIMIT = 30;

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <LabelTag tilt="left">
        <h2 id={id} className="m-0 font-heading text-3xl leading-none">
          {title}
        </h2>
      </LabelTag>
      {children}
    </section>
  );
}

export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading your profile" className="flex flex-col gap-4">
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

/** The /profile screen over the shop and profile ports. */
export function ProfileClient() {
  const { announce, region } = useStatusRegion();
  const port = useProfilePort();
  const client = useQueryClient();
  const me = useMe();
  const { list, equip } = useShop({ onAnnounce: announce });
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
  const byId = (id: string): Cosmetic | null =>
    shop?.catalogue.find((item) => item.id === id) ?? null;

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

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-3 py-4 min-[700px]:px-6">
      {region}
      {profile ? (
        <ProfileCard
          profile={profile}
          character={byId(profile.equipped.character)}
          frame={byId(profile.equipped.frame)}
          balance={shop?.balance ?? null}
          streak={streak.data ?? null}
        />
      ) : (
        <ProfileSkeleton />
      )}
      {profile && !profile.linked ? (
        <LinkCta
          link={linkProvider}
          onLinked={refetchAll}
          note="Room wins are not stored for guests."
        />
      ) : null}
      <div className="grid gap-8 min-[1000px]:grid-cols-2">
        <div className="flex flex-col gap-8">
          <Section id="profile-stats" title="Stats">
            {profile && history.data ? (
              <StatsGrid stats={statsOf(history.data, profile)} />
            ) : history.isError ? null : (
              <Skeleton className="h-24 w-full" />
            )}
          </Section>
          <Section id="profile-history" title="Daily history">
            <HistoryList
              rows={history.data ?? null}
              error={history.isError}
              onRetry={() => void history.refetch()}
            />
          </Section>
        </div>
        <Section id="profile-inventory" title="Your stuff">
          {shop ? (
            <InventoryGrid
              catalogue={shop.catalogue}
              inventory={shop.inventory}
              onEquip={(item) => equip.mutate({ cosmeticId: item.id, name: item.name })}
              equipPendingId={equip.isPending ? (equip.variables?.cosmeticId ?? null) : null}
            />
          ) : list.isError ? (
            <p role="alert" className="m-0">
              Your cosmetics did not load.{" "}
              <CrayonButton
                tone="daily"
                onClick={() => void list.refetch()}
                className="min-h-11 text-xl"
              >
                Retry
              </CrayonButton>
            </p>
          ) : (
            <Skeleton className="h-40 w-full" />
          )}
        </Section>
      </div>
    </main>
  );
}
