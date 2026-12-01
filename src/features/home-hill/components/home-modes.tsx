import { CalendarDays, Clock, type LucideIcon, Pencil, Shovel, User, Users } from "lucide-react";
import Link from "next/link";
import type * as React from "react";
import { crayonButtonClassName } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import type { Mode } from "~/shared/components/crayon/mode";
import { site } from "~/shared/config/site";
import { cn } from "~/shared/lib/utils";
import {
  dailyCopy,
  HOME_COPY,
  type HomeDaily,
  type HomeRequest,
  type HomeRoom,
  roomsLine,
} from "../copy";
import { ResetCountdown } from "./countdown";
import { DesktopLand, StackedGround } from "./land";
import { AugerIcon, Cloud, CupIcon, DigSite, Kite, SunMoon, WobbleFilter } from "./landmarks";
import { RoomActions } from "./room-actions";
import { ScribbleLayer } from "./scribble-layer";
import { StackedVillage, Village } from "./village";

export interface HomeModesProps {
  daily: HomeDaily;
  rooms: readonly HomeRoom[];
  request: HomeRequest | null;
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
  icon: Icon,
  title,
  line,
  children,
}: {
  mode: Mode;
  id: string;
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
        className="m-0 flex items-center gap-2.5 font-heading text-[28px] leading-[1.05] font-normal min-[700px]:text-[32px] min-[1700px]:text-4xl"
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

function LegalLinks() {
  return (
    <nav
      data-no-scribble=""
      aria-label="Legal"
      className="flex flex-wrap gap-x-3 rounded-[10px_4px_10px_4px] border-2 border-border bg-card px-3 py-1 text-sm shadow-[2px_2px_0_var(--color-shadow)]"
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

function NoticeBoard({ request }: { request: HomeRequest | null }) {
  const pin =
    "before:absolute before:top-[-6px] before:left-1/2 before:z-[1] before:-ml-[5px] before:size-[11px] before:rounded-full before:border-2 before:border-shadow before:bg-house-red before:content-['']";
  return (
    <div
      data-no-scribble=""
      className="relative max-w-[520px] self-stretch pb-10 before:absolute before:bottom-0 before:left-[18%] before:-z-10 before:h-12 before:w-2.5 before:rounded-b-[2px] before:border-[2.5px] before:border-t-0 before:border-shadow before:bg-pole before:content-[''] after:absolute after:right-[18%] after:bottom-0 after:-z-10 after:h-12 after:w-2.5 after:rounded-b-[2px] after:border-[2.5px] after:border-t-0 after:border-shadow after:bg-pole after:content-['']"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_112px] gap-2 rounded-[4px_8px_4px_8px] border-[6px] border-pole bg-cork p-2 shadow-[4px_5px_0_var(--color-shadow)] outline-[2.5px] outline-shadow min-[700px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] min-[700px]:gap-3 min-[700px]:p-3">
        {request ? (
          <>
            <div
              className={cn(
                "relative flex -rotate-1 flex-col gap-1.5 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card px-3 pt-3 pb-2.5 text-card-foreground shadow-[4px_5px_0_var(--color-shadow)]",
                pin,
              )}
            >
              <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <CupIcon className="size-[22px] shrink-0 rounded-md bg-chip" />
                Requested by {request.requester}
              </span>
              <p className="m-0 text-base leading-[1.3] font-bold min-[700px]:text-[17px]">
                {request.ask}
              </p>
              <span className="text-[13px] text-muted-foreground">
                Ends in {request.endsIn}
                {request.moreOpen > 0 ? ` · ${request.moreOpen} more requests open` : ""}
              </span>
            </div>
            {request.referenceSrc ? (
              <figure
                className={cn(
                  "relative m-0 flex rotate-3 flex-col gap-[3px] self-start rounded-[3px] border-[2.5px] border-shadow bg-house-white px-1.5 pt-1.5 pb-1 text-xs leading-[1.2] font-bold text-wood-ink shadow-[2px_3px_0_var(--color-shadow)]",
                  pin,
                )}
              >
                {/* biome-ignore lint/performance/noImgElement: small static reference art from /public */}
                <img
                  src={request.referenceSrc}
                  alt=""
                  width={160}
                  height={120}
                  className="block aspect-[4/3] h-auto w-full border-[1.5px] border-shadow"
                />
                <figcaption>Reference picture</figcaption>
              </figure>
            ) : (
              <span />
            )}
            {request.upNow ? (
              <div className="col-span-full flex items-center gap-2.5 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card px-2.5 py-1.5 text-sm text-card-foreground shadow-[4px_5px_0_var(--color-shadow)]">
                {/* biome-ignore lint/performance/noImgElement: small static drawing from /public */}
                <img
                  src={request.upNow.src}
                  alt=""
                  width={52}
                  height={39}
                  className="h-[39px] w-[52px] shrink-0 rounded-[2px] border-[1.5px] border-shadow"
                />
                <span>
                  <b>Up on the board:</b> {request.upNow.label} by {request.upNow.by}
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <p className="col-span-full m-0 rounded-xl border-3 border-dashed border-border bg-card p-3 text-card-foreground">
            New Requests get pinned here. Check the board for the ones open now.
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * The home page: one crayon hill with three places. Daily Dig is a dig site, Ghost Rooms a village
 * with a house per live room, Doodle Requests a notice board. Everything links into its mode.
 */
export function HomeModes({ daily, rooms, request }: HomeModesProps) {
  const dCopy = dailyCopy(daily);
  const live = roomsLine(rooms);
  const sky = cn("relative z-[2] flex min-w-0 flex-col justify-end gap-4", "min-[1180px]:pt-3");
  const ground = "relative flex min-w-0 flex-col items-start gap-3 pt-[18px] pb-5";
  const groundBand = cn(
    "absolute -inset-x-3 -top-[70px] bottom-0 -z-10 min-[700px]:-inset-x-6",
    "min-[1180px]:hidden",
  );
  const zone = cn(
    "group/zone flex min-w-0 flex-col",
    "min-[1180px]:row-span-2 min-[1180px]:grid min-[1180px]:grid-rows-subgrid",
  );

  return (
    <main data-paper="" className="relative isolate flex flex-1 flex-col overflow-x-clip">
      <ScribbleLayer />
      <WobbleFilter />
      <DesktopLand
        className={cn("absolute inset-x-0 bottom-0 -z-10 hidden", "min-[1180px]:block")}
      />
      <SunMoon className="pointer-events-none absolute top-1.5 right-2 size-[76px] min-[700px]:top-2.5 min-[700px]:right-[3%] min-[700px]:size-[clamp(88px,8vw,140px)]" />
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
          "relative z-[1] flex flex-1 flex-col px-3 min-[700px]:px-6",
          "min-[1180px]:grid min-[1180px]:grid-cols-[minmax(480px,1.2fr)_minmax(0,1.35fr)_minmax(0,1fr)] min-[1180px]:grid-rows-[1fr_auto] min-[1180px]:gap-x-[clamp(14px,1.4vw,40px)] min-[1180px]:px-[clamp(14px,1.4vw,40px)]",
        )}
      >
        <section data-paper="" aria-labelledby="home-daily" className={zone}>
          <div data-paper="" className={cn(sky, "pt-[34px]")}>
            <ModeSign
              mode="daily"
              id="home-daily"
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
              <LegalLinks />
            </div>
          </div>
        </section>

        <section data-paper="" aria-labelledby="home-rooms" className={zone}>
          <div data-paper="" className={cn(sky, "pt-[46px]")}>
            <ModeSign
              mode="multiplayer"
              id="home-rooms"
              icon={Users}
              title={HOME_COPY.multiplayer.title}
              line={HOME_COPY.multiplayer.line}
            >
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full border-2 border-shadow bg-success motion-safe:animate-live-pulse"
                />
                <b className="text-foreground">{live.lead}</b>
                {live.rest ? ` · ${live.rest}` : null}
              </li>
              <Fact icon={Users}>{HOME_COPY.multiplayer.players}</Fact>
            </ModeSign>
            {rooms.length > 0 ? (
              <>
                <div className={cn("hidden", "min-[1180px]:block")}>
                  <Village rooms={rooms} />
                </div>
                <div className="min-[1180px]:hidden">
                  <StackedVillage rooms={rooms} />
                </div>
              </>
            ) : (
              <Link
                href={HOME_COPY.multiplayer.href}
                className={cn(
                  "flex w-fit -rotate-3 flex-col items-start rounded-[4px_16px_18px_5px/5px_20px_20px_4px] border-[2.5px] border-shadow bg-wood px-3.5 pt-[5px] pb-[7px] font-heading text-[22px] leading-[1.05] text-wood-ink shadow-[2px_3px_0_var(--color-shadow)] hover:-translate-y-0.5 hover:-rotate-1",
                  focusOutline,
                )}
              >
                For sale
                <b className="text-[28px] font-normal underline decoration-house-red decoration-[3px] underline-offset-[3px]">
                  Build a room
                </b>
              </Link>
            )}
          </div>
          <div data-paper="" className={ground}>
            <StackedGround id="home-g-rooms" river className={cn(groundBand, "-bottom-[46px]")} />
            <RoomActions />
          </div>
        </section>

        <section data-paper="" aria-labelledby="home-draw" className={zone}>
          <div data-paper="" className={cn(sky, "pt-[46px]")}>
            <ModeSign
              mode="draw"
              id="home-draw"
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
            <StackedGround id="home-g-draw" className={groundBand} />
            {request ? (
              <LabelTag
                data-no-scribble=""
                tilt="none"
                className="flex max-w-[46ch] items-center gap-2.5 text-base"
              >
                <span className="flex size-[52px] shrink-0 items-center justify-center rounded-[10px] border-2 border-shadow bg-chip">
                  <AugerIcon className="size-11" />
                </span>
                <span>
                  The best drawing wins the <b>{request.reward.name}</b>, {request.reward.kind}.
                  <br />
                  <span className="text-muted-foreground">Looks only, never score.</span>
                </span>
              </LabelTag>
            ) : null}
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href={HOME_COPY.draw.href} className={crayonButtonClassName("draw")}>
                {HOME_COPY.draw.action}
              </Link>
              <Link
                href={HOME_COPY.draw.href}
                className={cn(crayonButtonClassName("secondary"), "px-4 text-[22px]")}
              >
                {HOME_COPY.draw.vote}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
