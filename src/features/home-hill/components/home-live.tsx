"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { PinnedDrawingSlot, useBillboard } from "~/features/ad-bounties";
import { useTodayProgress } from "~/features/daily-dig";
import { useRoomList } from "~/features/ghost-rooms";
import { useTRPC } from "~/trpc/react";
import { toHomeRequest } from "../featured-request";
import { HomeModes } from "./home-modes";

/**
 * Connected home hub: reads live public rooms from `useRoomList`, today's dig from
 * `useTodayProgress`, and the Featured_Request plus pinned drawing from `useBillboard`.
 */
export function LiveHomeModes({ supportHref }: { supportHref?: string | null }) {
  const daily = useTodayProgress();
  const roomList = useRoomList();
  const billboard = useBillboard();
  const trpc = useTRPC();
  const flags = useQuery({
    ...trpc.flags.get.queryOptions(),
    enabled: supportHref === undefined,
  });
  const resolvedSupportHref =
    supportHref !== undefined ? supportHref : flags.data?.sponsor_page ? "/sponsor" : null;

  const roomsError =
    roomList.available &&
    (roomList.status === "closed" ||
      roomList.status === "reconnecting" ||
      roomList.status === "outdated");

  const request = useMemo(
    () => (billboard.data ? toHomeRequest(billboard.data.requests, new Date()) : null),
    [billboard.data],
  );
  const pinnedDrawing = billboard.data?.pinned[0] ?? null;

  return (
    <HomeModes
      daily={daily}
      rooms={roomList.cards}
      request={request}
      supportHref={resolvedSupportHref}
      roomsError={roomsError}
      onRetryRooms={roomList.retry}
      billboardSlot={
        <PinnedDrawingSlot
          slot="home-billboard"
          drawing={pinnedDrawing}
          loading={billboard.isLoading}
          supportHref={resolvedSupportHref}
        />
      }
    />
  );
}
