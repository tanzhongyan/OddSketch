import Link from "next/link";
import { focusOutline } from "~/shared/components/crayon/focus";
import { cn } from "~/shared/lib/utils";
import type { HomeRoom } from "../copy";
import { HouseArt } from "./landmarks";

const H = 250;
const TAG_W = 32;
const TAG_H = 48;
const LEVEL_TOP = [0, 58] as const;
const FRONT_W = 72;
const BACK_W = 58;
const RATIO = 124 / 110;
const MAX_HOUSES = 12;

const tagClass =
  "flex flex-col justify-center rounded-[6px_12px_6px_12px] border-[2.5px] border-border bg-card px-3 pt-1 pb-[5px] leading-[1.2] text-foreground shadow-[2px_3px_0_var(--color-shadow)] transition-transform duration-100 motion-reduce:transition-none";

function TagText({ room }: { room: HomeRoom }) {
  return (
    <>
      <b className="truncate text-[15px]">{room.name}</b>
      <span className="text-sm whitespace-nowrap text-muted-foreground">
        {room.players} of {room.maxPlayers} ·{" "}
        <i className="font-bold text-brand-purple-ink not-italic">Join</i>
      </span>
    </>
  );
}

interface Placed {
  room: HomeRoom;
  k: number;
  x: number;
  bottom: number;
  w: number;
  h: number;
  apex: number;
  tag: { left: number; top: number } | null;
}

/** A fixed layout for each room count: the same count always looks the same. */
export function layoutVillage(rooms: readonly HomeRoom[]): Placed[] {
  const shown = rooms.slice(0, MAX_HOUSES);
  const front = Math.min(shown.length, 6);
  const back = shown.length - front;
  const placed: Placed[] = shown.map((room, k) => {
    const isFront = k < front;
    const w = isFront ? FRONT_W : BACK_W;
    const h = w * RATIO;
    // A back house sits in the gap between two front houses, higher up the back hill.
    const gap = Math.floor(((k - front + 0.5) * Math.max(1, front - 1)) / Math.max(1, back));
    const x = isFront ? ((k + 0.5) / front) * 100 : ((gap + 1) / front) * 100;
    const bottom = isFront ? (k % 2 ? 2 : 0) : 46;
    const apex = H - bottom - h + ((28 - (k % 3) * 6) / 124) * h;
    return { room, k, x, bottom, w, h, apex, tag: null };
  });
  const cap = shown.length <= 6 ? shown.length : 5;
  const busiest = [...placed]
    .sort((a, b) => b.room.players - a.room.players || a.k - b.k)
    .slice(0, cap)
    .sort((a, b) => a.x - b.x);
  const low = busiest.filter((_, i) => i % 2 === 0);
  const high = busiest.filter((_, i) => i % 2 === 1);
  const spread = (i: number, m: number) => (m <= 1 ? 0.5 : i / (m - 1));
  low.forEach((p, i) => {
    p.tag = { left: spread(i, low.length) * (100 - TAG_W), top: LEVEL_TOP[1] };
  });
  high.forEach((p, i) => {
    // Two tags sit between the low ones; three need the full spread to keep apart.
    const f = high.length >= 3 ? spread(i, high.length) : (i + 0.5) / high.length;
    p.tag = { left: f * (100 - TAG_W), top: LEVEL_TOP[0] };
  });
  return placed;
}

/** The village at 1180 px and up: houses on the crest, tags on strings, flags on the rest. */
export function Village({ rooms }: { rooms: readonly HomeRoom[] }) {
  const placed = layoutVillage(rooms);
  return (
    <ul
      aria-label="Public rooms"
      className="relative m-0 w-full list-none p-0"
      style={{ height: H }}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox={`0 0 100 ${H}`}
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 z-[11] size-full overflow-visible"
      >
        {placed.map((p) => {
          if (!p.tag) return null;
          const sx = Math.max(p.tag.left + 4, Math.min(p.tag.left + TAG_W - 4, p.x));
          const sy = p.tag.top + TAG_H - 4;
          return (
            <path
              key={p.room.code}
              d={`M${sx} ${sy}Q${(sx + p.x) / 2 + 1} ${(sy + p.apex) / 2} ${p.x} ${p.apex + 2}`}
              fill="none"
              className="stroke-border"
              strokeWidth="2.4"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </svg>
      {placed.map((p) => (
        <li key={p.room.code}>
          <Link href={`/rooms/${p.room.code}`} className="group text-foreground outline-none">
            <span
              className={cn(
                "absolute block transition-transform duration-100 group-hover:-translate-y-[3px] motion-reduce:transition-none",
                "group-focus-visible:rounded-md group-focus-visible:outline-3 group-focus-visible:outline-offset-3 group-focus-visible:outline-ring group-focus-visible:outline-dashed",
              )}
              style={{
                left: `calc(${p.x}% - ${p.w / 2}px)`,
                bottom: p.bottom,
                width: p.w,
                zIndex: p.bottom > 10 ? 5 : 10,
              }}
            >
              <HouseArt index={p.k} players={p.room.players} />
            </span>
            {p.tag ? (
              <span
                className={cn(
                  tagClass,
                  "absolute z-[14] group-hover:-translate-y-[3px]",
                  p.k % 2 ? "rotate-[1.2deg]" : "-rotate-[1.2deg]",
                )}
                style={{
                  left: `${p.tag.left}%`,
                  top: p.tag.top,
                  width: `${TAG_W}%`,
                  minHeight: TAG_H,
                }}
              >
                <TagText room={p.room} />
              </span>
            ) : (
              <span
                className="absolute z-[12] flex h-[22px] min-w-[30px] items-center rounded-[1px_9px_8px_1px/1px_11px_11px_1px] border-2 border-border bg-card px-1.5 text-xs leading-none font-bold text-foreground shadow-[1px_2px_0_var(--color-shadow)] before:absolute before:-top-[3px] before:-left-[4.5px] before:h-[30px] before:w-[3px] before:rounded-[2px] before:bg-border before:content-['']"
                style={{ left: `calc(${p.x}% + 4px)`, top: p.apex - 24 }}
              >
                <span className="sr-only">{p.room.name}, </span>
                {p.room.players}/{p.room.maxPlayers}
                <span className="sr-only"> players. Join</span>
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The village below 1180 px: up to four room tags, a row of houses and a "See all" plank. */
export function StackedVillage({ rooms }: { rooms: readonly HomeRoom[] }) {
  const busiest = [...rooms].sort((a, b) => b.players - a.players).slice(0, 4);
  const houses = rooms.slice(0, 6);
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label="Public rooms" className="m-0 grid list-none grid-cols-2 gap-2.5 p-0">
        {busiest.map((room, i) => (
          <li key={room.code}>
            <Link
              href={`/rooms/${room.code}`}
              className={cn(
                tagClass,
                "min-h-12 hover:-translate-y-[3px]",
                i % 2 ? "rotate-[1.2deg]" : "-rotate-[1.2deg]",
                focusOutline,
              )}
            >
              <TagText room={room} />
            </Link>
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="flex items-end justify-around gap-1 px-2">
        {houses.map((room, k) => (
          <span key={room.code} className="block w-[min(64px,15vw)]">
            <HouseArt index={k} players={room.players} />
          </span>
        ))}
      </div>
    </div>
  );
}
