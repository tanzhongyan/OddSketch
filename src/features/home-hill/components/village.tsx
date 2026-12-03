"use client";

import type { LobbyCard } from "@repo/shared/contract";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { type RoomState, roomCardState } from "~/features/ghost-rooms";
import { focusOutline } from "~/shared/components/crayon/focus";
import { cn } from "~/shared/lib/utils";
import { HOME_COPY } from "../copy";
import { homeRoomCap } from "../room-cap";
import { layoutVillage, villageColumns } from "../village-layout";
import { HouseArt } from "./landmarks";

const DEFAULT_VILLAGE_WIDTH = 505;

const tagCardClass =
  "flex flex-col justify-center rounded-[6px_12px_6px_12px] border-[2.5px] border-border bg-card px-2.5 py-1 leading-[1.15] text-foreground shadow-[2px_3px_0_var(--color-shadow)] transition-transform duration-100 motion-reduce:transition-none";

const plankClass =
  "flex flex-col justify-center overflow-hidden rounded-[5px_10px_5px_10px] border-2 border-border bg-card px-1.5 py-1 leading-[1.15] text-foreground shadow-[2px_3px_0_var(--color-shadow)] transition-transform duration-100 motion-reduce:transition-none";

function StateLine({
  room,
  state,
  compact,
}: {
  room: LobbyCard;
  state: RoomState;
  compact?: boolean;
}) {
  const size = compact ? "text-[11px]" : "text-[13px]";
  if (state === "open") {
    return (
      <span className={cn(size, "truncate whitespace-nowrap text-muted-foreground")}>
        {room.playerCount} of {room.maxPlayers}
        <span className="sr-only"> players, open. </span>
        <span aria-hidden="true"> · </span>
        <strong className="font-bold text-brand-purple-ink">Join</strong>
      </span>
    );
  }
  if (state === "mid_match") {
    return (
      <span className={cn(size, "truncate whitespace-nowrap text-muted-foreground")}>
        <span className="sr-only">
          {room.playerCount} of {room.maxPlayers} players,{" "}
        </span>
        <span className="inline-block capitalize">playing</span>
        <span className="sr-only">. </span>
        <span aria-hidden="true"> · </span>
        <strong className="font-bold text-brand-purple-ink">Watch</strong>
      </span>
    );
  }
  return (
    <span className={cn(size, "truncate whitespace-nowrap text-muted-foreground")}>
      <span className="sr-only">
        {room.playerCount} of {room.maxPlayers} players,{" "}
      </span>
      <span className="inline-block capitalize">full</span>
    </span>
  );
}

function RoomLabelBody({
  room,
  state,
  compact,
}: {
  room: LobbyCard;
  state: RoomState;
  compact?: boolean;
}) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      <strong
        className={cn(
          "line-clamp-2 leading-[1.12] font-bold break-words",
          compact ? "text-[13px]" : "text-[14px]",
        )}
      >
        {room.name}
        <span className="sr-only">, </span>
      </strong>
      <StateLine room={room} state={state} compact={compact} />
    </span>
  );
}

/** The "+N more rooms" card under the houses. The full list is on /rooms. */
function MoreRoomsLink({ count }: { count: number }) {
  return (
    <Link
      href="/rooms"
      className={cn(
        tagCardClass,
        "min-h-11 self-start px-3 font-bold text-brand-purple-ink hover:-translate-y-[3px]",
        focusOutline,
      )}
    >
      {`+${count} more rooms`}
    </Link>
  );
}

/** Empty fenced plot with a "For sale" paper notice when 0 public rooms exist. */
export function EmptyVillagePlot() {
  return (
    <div data-no-scribble="" className="flex flex-col items-start gap-2">
      <div className="flex items-end gap-3">
        <svg
          aria-hidden="true"
          viewBox="0 0 120 44"
          className="h-11 w-[120px] shrink-0 overflow-visible"
        >
          <path
            d="M8 14h104M8 28h104"
            className="stroke-pole"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {[14, 38, 62, 86, 106].map((x) => (
            <path
              key={x}
              d={`M${x} 8l4-5 4 5v33h-8z`}
              className="fill-wood stroke-shadow"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          ))}
        </svg>
        {/* A picture only: a paper notice nailed to the fence, not a link or button. */}
        <div
          aria-hidden="true"
          className="relative flex w-fit rotate-2 flex-col items-start rounded-[3px] border-2 border-border bg-card px-3 pt-1.5 pb-2 shadow-[2px_3px_0_var(--color-shadow)]"
        >
          <span className="absolute top-1.5 left-1/2 size-2 -translate-x-1/2 rounded-full border border-border bg-house-red" />
          <span className="mt-2 font-heading text-lg leading-tight text-card-foreground">
            {HOME_COPY.multiplayer.forSale}
          </span>
          <span className="text-sm text-muted-foreground">{HOME_COPY.multiplayer.emptyPlot}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The desktop village (1180 px and up): one doodle house and label for the first 3 public rooms in
 * `sortRoomCards` order, then a "+N more rooms" link to /rooms.
 */
export function Village({ rooms }: { rooms: readonly LobbyCard[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [widthPx, setWidthPx] = useState(DEFAULT_VILLAGE_WIDTH);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidthPx(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { shown: ordered, more } = homeRoomCap(rooms);
  const columns = villageColumns(widthPx);
  const layout = layoutVillage(ordered.length, columns, widthPx);
  const isPlankMode = ordered.length > 6;

  return (
    <div ref={containerRef} className="relative w-full">
      <ul
        aria-label="Public rooms"
        className="relative m-0 w-full list-none p-0"
        style={{ height: layout.height }}
      >
        {isPlankMode ? (
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox={`0 0 ${widthPx} ${layout.height}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 z-[1] size-full overflow-visible"
          >
            {layout.rowLedges.map((ledgeY, rowIdx) => (
              <path
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed back-to-front row indices
                key={rowIdx}
                d={`M0 ${ledgeY} Q ${widthPx * 0.5} ${ledgeY - 5} ${widthPx} ${ledgeY} L ${widthPx} ${ledgeY + 12} Q ${widthPx * 0.5} ${ledgeY + 7} 0 ${ledgeY + 12} Z`}
                className={
                  rowIdx === 0
                    ? "fill-hill-front stroke-hill-front-hatch"
                    : "fill-hill-back stroke-hill-back-hatch"
                }
                strokeWidth="2"
              />
            ))}
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox={`0 0 ${widthPx} ${layout.height}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 z-[11] size-full overflow-visible"
          >
            {layout.plots.map((p) => {
              const room = ordered[p.index];
              if (!room) return null;
              const sx = Math.max(
                p.label.left + 8,
                Math.min(p.label.left + p.label.width - 8, p.x),
              );
              const sy = p.label.top + p.label.height - 2;
              const apexY = p.y - p.houseHeight + p.houseHeight * 0.16;
              return (
                <path
                  key={room.code}
                  d={`M${sx} ${sy} Q ${(sx + p.x) / 2 + 4} ${(sy + apexY) / 2} ${p.x} ${apexY}`}
                  fill="none"
                  className="stroke-border"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        )}

        {layout.plots.map((p) => {
          const room = ordered[p.index];
          if (!room) return null;
          const state = roomCardState(room);
          const full = state === "full";
          const houseZ = 10 + (10 - p.row * 2);
          const labelZ = p.style === "string-tag" ? 24 : houseZ + 1;

          const houseNode = (
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute block transition-transform duration-100 motion-reduce:transition-none",
                !full && "group-hover:-translate-y-[3px] group-focus-within:-translate-y-[3px]",
              )}
              style={{
                left: p.x - p.houseWidth / 2,
                top: p.y - p.houseHeight,
                width: p.houseWidth,
                zIndex: houseZ,
              }}
            >
              <HouseArt index={p.index} players={room.playerCount} />
            </span>
          );

          const labelStyle: React.CSSProperties = {
            left: p.label.left,
            top: p.label.top,
            width: p.label.width,
            height: p.label.height,
            zIndex: labelZ,
            transform: `rotate(${p.tiltDeg}deg)`,
          };

          if (full) {
            return (
              <li key={room.code} data-no-scribble="" data-room-state="full">
                {houseNode}
                <div
                  className={cn(
                    p.style === "plank" ? plankClass : tagCardClass,
                    "absolute bg-muted text-muted-foreground shadow-none",
                  )}
                  style={labelStyle}
                >
                  <RoomLabelBody room={room} state={state} compact={p.style === "plank"} />
                </div>
              </li>
            );
          }

          return (
            <li key={room.code} data-no-scribble="" data-room-state={state} className="group">
              {houseNode}
              <Link
                href={`/rooms/${room.code}`}
                className={cn(
                  p.style === "plank" ? plankClass : tagCardClass,
                  "absolute text-foreground group-hover:-translate-y-[3px] focus-visible:-translate-y-[3px]",
                  focusOutline,
                )}
                style={labelStyle}
              >
                <RoomLabelBody room={room} state={state} compact={p.style === "plank"} />
              </Link>
            </li>
          );
        })}
      </ul>
      {more > 0 ? <MoreRoomsLink count={more} /> : null}
    </div>
  );
}

/**
 * The village below 1180 px: the first 3 public rooms as tags in a grid (2 columns from 360 px,
 * 1 column below), over their houses, then a "+N more rooms" link to /rooms.
 */
export function StackedVillage({ rooms }: { rooms: readonly LobbyCard[] }) {
  const { shown: ordered, more } = homeRoomCap(rooms);
  const houses = ordered;

  return (
    <div className="flex flex-col gap-3">
      <ul
        aria-label="Public rooms"
        className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 min-[360px]:grid-cols-2"
      >
        {ordered.map((room, i) => {
          const state = roomCardState(room);
          const full = state === "full";
          const tilt = i % 2 ? "rotate-[0.8deg]" : "-rotate-[0.8deg]";

          if (full) {
            return (
              <li key={room.code} data-no-scribble="" data-room-state="full">
                <div
                  className={cn(
                    tagCardClass,
                    "min-h-12 bg-muted text-muted-foreground shadow-none",
                    tilt,
                  )}
                >
                  <RoomLabelBody room={room} state={state} />
                </div>
              </li>
            );
          }

          return (
            <li key={room.code} data-no-scribble="" data-room-state={state}>
              <Link
                href={`/rooms/${room.code}`}
                className={cn(
                  tagCardClass,
                  "min-h-12 hover:-translate-y-[3px]",
                  tilt,
                  focusOutline,
                )}
              >
                <RoomLabelBody room={room} state={state} />
              </Link>
            </li>
          );
        })}
      </ul>
      <div aria-hidden="true" className="flex items-end justify-around gap-1 px-2">
        {houses.map((room, k) => (
          <span key={room.code} className="block w-[min(64px,15vw)]">
            <HouseArt index={k} players={room.playerCount} />
          </span>
        ))}
      </div>
      {more > 0 ? <MoreRoomsLink count={more} /> : null}
    </div>
  );
}
