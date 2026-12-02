"use client";

import { PUBLIC_ROOMS_MAX } from "@repo/shared/contract";
import { useRouter } from "next/navigation";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { useCreateRoom } from "../hooks/use-create-room";
import { useRoomList } from "../hooks/use-room-list";
import { roomCategories } from "../lib/categories";
import { CreateRoomDialog } from "./create-room-dialog";
import { JoinByCode } from "./join-by-code";
import { RoomList } from "./room-list";

const categories = roomCategories();

/** The /rooms screen: create, join by code and the live list of public rooms. */
export function RoomsHome() {
  const router = useRouter();
  const list = useRoomList();
  const { state, create, reset } = useCreateRoom();

  const listStatus = !list.available
    ? "unavailable"
    : list.status === "closed" || list.status === "reconnecting" || list.status === "outdated"
      ? "error"
      : list.loaded
        ? "ready"
        : "loading";

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
      <ModeHeader
        mode="multiplayer"
        title="Ghost Rooms"
        line="Draw fast, pass the pumpkin, keep your hearts."
        backHref="/"
        backLabel="All modes"
      />
      <div className="flex flex-col gap-5 px-3 min-[700px]:px-6">
        {list.available ? (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <CreateRoomDialog
                categories={categories}
                state={state}
                onDismissCap={reset}
                onCreate={async (settings) => {
                  const code = await create(settings);
                  if (code) router.push(`/rooms/${code}`);
                }}
              />
              <JoinByCode onJoin={(code) => router.push(`/rooms/${code}`)} />
            </div>
            <section aria-labelledby="public-rooms" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="public-rooms" className="m-0 font-heading text-2xl">
                  Public rooms
                </h2>
                {listStatus === "ready" ? (
                  <p className="m-0 text-base text-muted-foreground min-[700px]:text-sm">
                    {list.cards.length} of {PUBLIC_ROOMS_MAX} public rooms in use
                  </p>
                ) : null}
              </div>
              <RoomList status={listStatus} cards={list.cards} onRetry={list.retry} />
            </section>
          </>
        ) : (
          <RoomList status="unavailable" cards={[]} />
        )}
      </div>
    </main>
  );
}
