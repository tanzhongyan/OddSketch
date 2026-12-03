"use client";

import { useMemo } from "react";
import { PinnedDrawingSlot, useBillboard } from "~/features/ad-bounties";
import { useTodayProgress } from "~/features/daily-dig";
import { useRoomList } from "~/features/ghost-rooms";
import { toHomeRequest } from "../featured-request";
import { HomeModes } from "./home-modes";

/**
 * Connected home hub: reads live public rooms from `useRoomList`, today's dig from
 * `useTodayProgress`, and the Featured_Request plus pinned drawing from `useBillboard`.
 */
export function LiveHomeModes({ supportHref }: { supportHref: string | null }) {
  const daily = useTodayProgress();
  const roomList = useRoomList();
  const billboard = useBillboard();

  const roomsError =
    roomList.available &&
    (roomList.status === "closed" ||
      roomList.status === "reconnecting" ||
      roomList.status === "outdated");

  const request = useMemo(
    () => (billboard.data ? toHomeRequest(billboard.data.requests, new Date()) : null),
    [billboard.data],
  );
  const pinned = billboard.data?.pinned ?? [];

  return (
    <HomeModes
      daily={daily}
      rooms={roomList.cards}
      request={request}
      supportHref={supportHref}
      roomsError={roomsError}
      onRetryRooms={roomList.retry}
      billboardSlot={
        <PinnedDrawingSlot
          slot="home-billboard"
          drawing={pinned[0] ?? null}
          loading={billboard.isLoading}
          supportHref={supportHref}
        />
      }
      skyA={
        <PinnedDrawingSlot
          slot="home-sky-a"
          drawing={pinned[1] ?? null}
          loading={billboard.isLoading}
          supportHref={supportHref}
        />
      }
      skyB={
        <PinnedDrawingSlot
          slot="home-sky-b"
          drawing={pinned[2] ?? null}
          loading={billboard.isLoading}
          supportHref={supportHref}
        />
      }
    />
  );
}
