"use client";

import type { LobbyCard } from "@repo/shared/contract";
import { CalendarDays, Clock, type LucideIcon, Pencil, Shovel, User, Users } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { AdSlot } from "~/shared/components/ad-slot";
import { CrayonButton, crayonButtonClassName } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import type { Mode } from "~/shared/components/crayon/mode";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { site } from "~/shared/config/site";
import { cn } from "~/shared/lib/utils";
import { dailyCopy, HOME_COPY, type HomeDaily, type HomeRequest, roomsLine } from "../copy";
import { ResetCountdown } from "./countdown";
import {
  BottomBillboard,
  HILL_ROW_HEIGHT,
  HILL_ROW_OVERLAP,
  HillRow,
  type RenderBillboard,
  useWide,
} from "./hill-billboards";
import { DesktopLand, GrassLayer, RiverBand, StackedGround } from "./land";
import { Cloud, DigSite, Kite, SunMoon } from "./landmarks";
import { NoticeBoard } from "./notice-board";
import { RoomActions } from "./room-actions";
import { ScribbleLayer } from "./scribble-layer";
import { EmptyVillagePlot, StackedVillage, Village } from "./village";

export interface HomeModesProps {
  daily: HomeDaily;
  rooms: readonly LobbyCard[];
  request: HomeRequest | null;
  /** `/sponsor` while sponsor_page is on, else null. */
  supportHref?: string | null;
  /** Renders one billboard slot; live home passes `PinnedDrawingSlot`. Defaults to an empty AdSlot. */
  renderBillboard?: RenderBillboard;
  /** True when the live room directory failed to load. */
  roomsError?: boolean;
  /** Retry callback for a failed room directory connection. */
  onRetryRooms?: () => void;
}

const signTape: Record<Mode, string> = {
  daily: "before:bg-mode-daily",
  multiplayer: "before:bg-mode-multiplayer",
  draw: "before:bg-mode-draw",
};
const signChip: Record<Mode, string> = {
  daily: "bg-mode-daily text-mode-daily-ink",
  multiplayer: "bg-mode-multiplayer text-mode-multiplayer-ink",
  draw: "bg-mode-draw text-mode-draw-ink",
};
const signTilt: Record<Mode, string> = {
  daily: "-rotate-1",
  multiplayer: "rotate-[0.8deg]",
  draw: "-rotate-[0.6deg]",
};

function Fact({ icon: Icon, children }: { icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5">
      {Icon ? (
        <Icon
          aria-hidden="true"
          className="size-[18px] shrink-0 text-foreground"
          strokeWidth={2.2}
        />
      ) : null}
      {children}
    </li>
  );
}

/** A place's sign: a taped label with the mode icon, one line and a few facts. */
function ModeSign({
  mode,
  id,
  href,
  icon: Icon,
  title,
  line,
  children,
}: {
  mode: Mode;
  id: string;
  href: string;
  icon: LucideIcon;
  title: string;
  line: string;
  children: React.ReactNode;
}) {
  return (
    <LabelTag
      data-no-scribble=""
      tilt="none"
      className={cn(
        "flex max-w-full flex-col gap-1 self-start px-4 pt-2.5 pb-3 transition-transform duration-150 group-hover/zone:-rotate-2 group-focus-within/zone:-rotate-2 motion-reduce:transition-none min-[700px]:max-w-[46ch]",
        "before:absolute before:-top-[11px] before:left-[18px] before:h-5 before:w-16 before:-rotate-4 before:rounded-[2px_3px_2px_3px] before:border-2 before:border-border before:content-['']",
        signTape[mode],
        signTilt[mode],
      )}
    >
      <h2
        id={id}
        className="m-0 font-heading text-[28px] leading-[1.05] font-normal min-[700px]:text-[32px] min-[1700px]:text-4xl"
      >
        <Link
          href={href}
          className={cn(
            "flex items-center gap-2.5 text-inherit no-underline outline-none cursor-pointer",
            // The stretched layer covers the whole sign, so a tap anywhere on it follows the link.
            "after:absolute after:inset-0 after:content-['']",
            "focus-visible:after:outline-3 focus-visible:after:outline-offset-3 focus-visible:after:outline-ring focus-visible:after:outline-dashed",
          )}
        >
          <span
            className={cn(
              "inline-flex size-[30px] shrink-0 items-center justify-center rounded-[50%_46%_52%_44%] border-2 border-border p-1 min-[700px]:size-[34px]",
              signChip[mode],
            )}
          >
            <Icon aria-hidden="true" className="size-full" strokeWidth={2.2} />
          </span>
          {title}
        </Link>
      </h2>
      <p className="m-0 text-base leading-[1.3] font-semibold text-pretty min-[700px]:text-[17px]">
        {line}
      </p>
      <ul className="m-0 flex list-none flex-wrap gap-x-3.5 gap-y-0.5 p-0 text-base text-muted-foreground min-[700px]:text-[15px]">
        {children}
      </ul>
    </LabelTag>
  );
}

/** The wooden stake under the dig tag. */
const stake =
  "flex min-w-0 rotate-2 flex-col items-center after:-mt-0.5 after:h-[34px] after:w-2 after:rounded-[0_0_3px_3px] after:border-[2.5px] after:border-t-0 after:border-shadow after:bg-pole after:content-['']";

function Pips({ daily }: { daily: HomeDaily }) {
  const current = daily.results.length;
  return (
    <span
      role="img"
      aria-label={`${daily.results.length} of 7 rounds done`}
      className="col-span-full mt-0.5 mb-1 flex gap-[3px]"
    >
      {Array.from({ length: 7 }, (_, i) => {
        const tier = daily.results[i];
        const done = i < current;
        const now = i === current;
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: the seven rounds are fixed slots
            key={i}
            className={cn(
              "flex size-[18px] items-center justify-center rounded-full border-2 border-border bg-card text-[11px] leading-none font-bold",
              done && tier === null && "border-dashed text-error",
              done && tier === 1 && "bg-tier-1",
              done && tier === 2 && "bg-tier-2",
              done && tier === 3 && "bg-tier-3",
              done && tier === 4 && "bg-tier-4",
              done && tier === 5 && "bg-tier-5",
              done && tier === 6 && "bg-tier-6",
              now &&
                "bg-mode-daily text-mode-daily-ink outline-2 outline-offset-1 outline-brand-purple",
            )}
          >
            {now ? i + 1 : done && tier === null ? "x" : null}
          </span>
        );
      })}
    </span>
  );
}

function DigTag({ daily }: { daily: HomeDaily }) {
  const { status } = dailyCopy(daily);
  return (
    <LabelTag
      data-no-scribble=""
      tilt="none"
      className="grid w-full max-w-[190px] grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-0.5 text-[15px] min-[700px]:w-[188px]"
    >
      <span className="col-span-full text-base font-bold">{status}</span>
      {daily.results.length < 7 ? <Pips daily={daily} /> : null}
      <span className="font-pixel text-[22px] leading-none">{daily.depthM} m</span>
      <span className="text-sm text-muted-foreground">{daily.layer ?? "still on the lawn"}</span>
      <span className="text-sm whitespace-nowrap text-muted-foreground">New dig in</span>
      <ResetCountdown className="text-base whitespace-nowrap" />
    </LabelTag>
  );
}

/** Height in px of the desktop legal-links line under the hill row: a 36 px pill and 12 px below it. */
const LEGAL_BLOCK_HEIGHT = 48;
// Drawn land is moved down by this many px at >=1180 px (trial, owner-approved).
const LAND_SHIFT = 50;

function LegalLinks({ className }: { className?: string }) {
  return (
    <nav
      data-no-scribble=""
      aria-label="Legal"
      className={cn(
        "flex flex-wrap gap-x-3 rounded-[10px_4px_10px_4px] border-2 border-border bg-card px-3 py-1 text-sm shadow-[2px_2px_0_var(--color-shadow)]",
        className,
      )}
    >
      {site.nav.footer.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "inline-flex min-h-6 items-center text-muted-foreground hover:text-foreground",
            focusOutline,
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The home page: one crayon hill with three places. Daily Dig is a dig site, Ghost Rooms a village
 * with a house per live room, Doodle Requests a notice board. Everything links into its mode.
 */
export function HomeModes({
  daily,
  rooms,
  request,
  supportHref = null,
  renderBillboard,
  roomsError = false,
  onRetryRooms,
}: HomeModesProps) {
  const wide = useWide();
  const renderSlot: RenderBillboard =
    renderBillboard ?? ((slot) => <AdSlot slot={slot} drawing={null} supportHref={supportHref} />);
  const dCopy = dailyCopy(daily);
  const live = roomsLine(rooms);
  const sky = cn("relative z-[2] flex min-w-0 flex-col justify-end gap-4", "min-[1180px]:pt-3");
  const ground = "relative flex min-w-0 flex-col items-start gap-3 pt-[18px] pb-5";
  const groundBand = cn(
    "absolute -inset-x-3 -top-[70px] bottom-0 -z-10 min-[700px]:-inset-x-6",
    "min-[1180px]:hidden",
  );
  // Shortcut: the grass runs 9999 px down from the Daily Dig ground top; main clips it below 1180 px
  // (overflow-clip above), so it reaches the page bottom without measuring. Upgrade: measure main if the page ever scrolls inside a box.
  // SVGs do not stretch between left and right insets, so the width is set explicitly.
  const grass = cn(
    "-z-10 top-0 h-[9999px] -left-3 w-[calc(100%+24px)] min-[700px]:-left-6 min-[700px]:w-[calc(100%+48px)] min-[1180px]:hidden",
  );
  // A river band centred on the boundary between two zones, below 1180 px.
  const riverBand = cn(
    "-z-10 absolute -top-5 -left-3 w-[calc(100%+24px)] min-[700px]:-left-6 min-[700px]:w-[calc(100%+48px)] min-[1180px]:hidden",
  );
  const zone = cn(
    "group/zone relative flex min-w-0 flex-col",
    "min-[1180px]:row-span-2 min-[1180px]:grid min-[1180px]:grid-rows-subgrid",
  );

  return (
    <main
      data-paper=""
      className="relative isolate flex flex-1 flex-col overflow-x-clip max-[1180px]:overflow-clip"
    >
      <ScribbleLayer />
      <DesktopLand
        extend={HILL_ROW_HEIGHT - HILL_ROW_OVERLAP + LEGAL_BLOCK_HEIGHT - LAND_SHIFT}
        className={cn("absolute inset-x-0 bottom-0 -z-10 hidden", "min-[1180px]:block")}
      />
      <SunMoon className="pointer-events-none absolute top-1.5 right-2 size-[76px] min-[700px]:top-2.5 min-[700px]:right-[3%] min-[700px]:size-[clamp(88px,8vw,140px)] min-[1180px]:right-auto min-[1180px]:left-[calc(61.3%+51px)]" />
      <Cloud className="pointer-events-none absolute top-3.5 right-[180px] hidden h-14 w-[150px] min-[700px]:block min-[1180px]:right-auto min-[1180px]:left-[38%]" />
      <Cloud className="pointer-events-none absolute top-24 right-[18%] hidden h-[42px] w-[110px] min-[1180px]:block" />
      <Kite className="pointer-events-none absolute top-1 left-[58%] hidden h-[136px] w-24 min-[1180px]:block" />

      <div className="relative z-[2] flex flex-col gap-0.5 pt-2 pr-24 pl-3.5 min-[700px]:pt-2.5 min-[700px]:pr-6 min-[700px]:pl-[92px] min-[1180px]:max-w-[min(60%,760px)] min-[1180px]:pt-3 min-[1180px]:pr-8">
        <h1 className="m-0 font-heading text-[34px] leading-[1.05] font-normal text-balance min-[700px]:text-[40px] min-[1700px]:text-[46px]">
          {HOME_COPY.title}{" "}
          <u className="decoration-mode-daily decoration-[7px] underline-offset-4">
            {HOME_COPY.titleMark}
          </u>
        </h1>
        <p className="m-0 max-w-[60ch] text-muted-foreground">{HOME_COPY.intro}</p>
      </div>

      <div
        className={cn(
          "relative z-[1] flex flex-1 flex-col px-3 min-[700px]:px-6 min-[1180px]:z-auto",
          "min-[1180px]:grid min-[1180px]:grid-cols-[minmax(480px,1.2fr)_minmax(0,1.35fr)_minmax(0,1fr)] min-[1180px]:grid-rows-[1fr_auto] min-[1180px]:gap-x-[clamp(14px,1.4vw,40px)] min-[1180px]:px-[clamp(14px,1.4vw,40px)]",
        )}
      >
        <section data-paper="" aria-labelledby="home-daily" className={zone}>
          <div data-paper="" className={cn(sky, "pt-[34px]")}>
            <ModeSign
              mode="daily"
              id="home-daily"
              href={HOME_COPY.daily.href}
              icon={Shovel}
              title={HOME_COPY.daily.title}
              line={HOME_COPY.daily.line}
            >
              <Fact icon={User}>{HOME_COPY.daily.facts[0]}</Fact>
              <Fact icon={Clock}>{HOME_COPY.daily.facts[1]}</Fact>
              <Fact icon={CalendarDays}>{HOME_COPY.daily.facts[2]}</Fact>
            </ModeSign>
            <div className="flex min-w-0 items-end gap-1 min-[700px]:gap-2">
              <div className="w-[min(160px,42vw)] shrink-0 leading-none min-[700px]:w-[236px] min-[1700px]:w-[280px]">
                <DigSite dug={daily.depthM > 0} className="-mb-[9px]" />
              </div>
              <div className={cn(stake, "flex-1 min-[700px]:flex-none")}>
                <DigTag daily={daily} />
              </div>
            </div>
          </div>
          <div data-paper="" className={cn(ground, "pt-0")}>
            <GrassLayer id="home-one-grass" className={grass} />
            <StackedGround id="home-g-daily" className={cn(groundBand, "-bottom-[46px]")} />
            <div className="flex w-full flex-col items-start gap-3 pt-3.5 min-[700px]:pl-[clamp(0px,3vw,48px)]">
              <Link
                href={HOME_COPY.daily.href}
                className={cn(
                  crayonButtonClassName("daily", "lg"),
                  "w-full px-5 text-[27px] whitespace-nowrap min-[700px]:w-auto",
                )}
              >
                {dCopy.action}
              </Link>
              {/* At 1180 px and up the links move under the hill row; this copy keeps its space, unseen. */}
              <LegalLinks className="max-[1179px]:hidden min-[1180px]:invisible" />
            </div>
          </div>
        </section>

        <section data-paper="" aria-labelledby="home-rooms" className={zone}>
          <RiverBand className={riverBand} />
          <div data-paper="" className={cn(sky, "pt-[46px]")}>
            <ModeSign
              mode="multiplayer"
              id="home-rooms"
              href={HOME_COPY.multiplayer.href}
              icon={Users}
              title={HOME_COPY.multiplayer.title}
              line={HOME_COPY.multiplayer.line}
            >
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="relative size-3 shrink-0">
                  <span className="absolute inset-0 rounded-full bg-[color-mix(in_oklch,var(--color-success)_30%,transparent)] opacity-0 motion-safe:animate-live-pulse" />
                  <span className="relative block size-full rounded-full border-2 border-shadow bg-success" />
                </span>
                <b className="text-foreground">{live.lead}</b>
                {live.rest ? ` · ${live.rest}` : null}
              </li>
              <Fact icon={Users}>{HOME_COPY.multiplayer.players}</Fact>
            </ModeSign>
            {roomsError && rooms.length === 0 ? (
              <StickerCard data-no-scribble="" role="alert" className="max-w-md gap-2.5 py-4">
                <h3 className="m-0 font-heading text-2xl">The room list did not load</h3>
                <p className="m-0 text-sm">Check your connection, then try again.</p>
                {onRetryRooms ? (
                  <CrayonButton tone="multiplayer" onClick={onRetryRooms} className="self-start">
                    Try again
                  </CrayonButton>
                ) : null}
              </StickerCard>
            ) : rooms.length > 0 ? (
              <>
                <div className={cn("hidden", "min-[1180px]:block")}>
                  <Village rooms={rooms} />
                </div>
                <div className="min-[1180px]:hidden">
                  <StackedVillage rooms={rooms} />
                </div>
              </>
            ) : (
              <EmptyVillagePlot />
            )}
          </div>
          <div data-paper="" className={ground}>
            <RoomActions rooms={rooms} />
          </div>
        </section>

        <section data-paper="" aria-labelledby="home-draw" className={zone}>
          <RiverBand className={riverBand} />
          <div data-paper="" className={cn(sky, "pt-[46px]")}>
            <ModeSign
              mode="draw"
              id="home-draw"
              href={HOME_COPY.draw.href}
              icon={Pencil}
              title={HOME_COPY.draw.title}
              line={HOME_COPY.draw.line}
            >
              <Fact icon={User}>{HOME_COPY.draw.facts[0]}</Fact>
              <Fact icon={Clock}>{HOME_COPY.draw.facts[1]}</Fact>
            </ModeSign>
            <NoticeBoard request={request} />
          </div>
          <div data-paper="" className={ground}>
            <div className="flex flex-wrap items-center gap-2">
              {request ? (
                <Link
                  href={request.phase === "drawing" ? request.drawHref : request.voteHref}
                  className={cn(crayonButtonClassName("draw"), "px-4 text-[22px]")}
                >
                  {request.phase === "drawing" ? HOME_COPY.draw.action : HOME_COPY.draw.vote}
                </Link>
              ) : null}
              <Link
                href={HOME_COPY.draw.href}
                className={cn(crayonButtonClassName("secondary"), "px-3.5 text-[21px]")}
              >
                {HOME_COPY.draw.seeAll}
              </Link>
            </div>
            <BottomBillboard wide={wide} renderBillboard={renderSlot} />
          </div>
        </section>
      </div>

      <HillRow wide={wide} renderBillboard={renderSlot} />
      {/* z-[2] lifts this row above the zones' grass, which is 9999 px tall below the Daily Dig ground. */}
      <div className="relative z-[2] flex px-3 pb-3 min-[700px]:px-6">
        <LegalLinks />
      </div>
    </main>
  );
}
