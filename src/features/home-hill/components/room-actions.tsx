"use client";

import type { LobbyCard } from "@repo/shared/contract";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { JoinByCode } from "~/features/ghost-rooms";
import { crayonButtonClassName } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { HOME_COPY } from "../copy";
import { quickJoinHref } from "../quick-join";

const plank =
  "relative flex h-auto min-h-[46px] items-center justify-center rounded-[4px_16px_18px_5px/5px_20px_20px_4px] border-[2.5px] border-shadow bg-wood px-3.5 pt-0.5 pb-1 text-center font-heading text-xl leading-[1.05] font-normal text-wood-ink shadow-[2px_3px_0_var(--color-shadow)] transition-transform duration-100 hover:bg-wood motion-reduce:transition-none min-[700px]:text-[22px]";

/** The signpost (Create room, Join by code) and the Quick join button under the village. */
export function RoomActions({ rooms }: { rooms: readonly LobbyCard[] }) {
  const copy = HOME_COPY.multiplayer;
  const router = useRouter();
  const [joining, setJoining] = useState(false);
  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-3.5">
        <div className="relative flex flex-row flex-wrap justify-center gap-x-2 gap-y-1.5 pb-6 before:absolute before:top-[-8px] before:bottom-0 before:left-1/2 before:-ml-1 before:w-[9px] before:rounded-[3px_3px_1px_1px] before:border-[2.5px] before:border-shadow before:bg-pole before:content-['']">
          <Link
            href={copy.href}
            className={cn(plank, "-rotate-3 hover:-translate-y-0.5 hover:-rotate-1", focusOutline)}
          >
            {copy.create}
          </Link>
          <Button
            type="button"
            aria-expanded={joining}
            aria-controls="home-join-code"
            onClick={() => setJoining((open) => !open)}
            className={cn(
              plank,
              "rotate-[2.5deg] rounded-[16px_4px_5px_18px/20px_5px_4px_20px] hover:-translate-y-0.5 hover:-rotate-1",
              focusOutline,
            )}
          >
            {copy.join}
          </Button>
        </div>
        <Link
          href={quickJoinHref(rooms, copy.href)}
          className={cn(crayonButtonClassName("multiplayer"), "mb-6")}
        >
          {copy.quick}
        </Link>
      </div>
      {joining ? (
        <div
          id="home-join-code"
          className="rounded-xl border-[2.5px] border-border bg-card p-3 min-[1180px]:relative min-[1180px]:z-[3]"
        >
          <JoinByCode onJoin={(code) => router.push(`/rooms/${code}`)} />
        </div>
      ) : null}
    </div>
  );
}
