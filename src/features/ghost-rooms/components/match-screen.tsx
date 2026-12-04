import type * as React from "react";
import { useEffect, useState } from "react";
import { StaticCanvas } from "~/features/canvas-engine";
import { ThingsThatCount, useSoundSetting } from "~/features/daily-dig";
import { GuessBubble } from "~/shared/components/crayon/guess-bubble";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { useFuseNow } from "../hooks/use-fuse-now";
import { type BalloonStage, balloonScale, balloonStage } from "../lib/balloon";
import { clampHandle } from "../lib/handle";
import { TICK_GAP_MS } from "../lib/pumpkin-motion";
import type { RoomSound } from "../lib/room-sound";
import {
  fuseShare,
  type ResultView,
  type RoomState,
  type selectRole,
} from "../realtime/room-state";
import { ChatPanel } from "./chat-panel";
import { type BalloonOutcome, FuseBalloon } from "./fuse-balloon";
import { PlayerRoster } from "./player-roster";
import { PumpkinBurst } from "./pumpkin-burst";
import { TombstoneList } from "./tombstone-list";
import { TurnResult } from "./turn-result";

export interface MatchScreenProps {
  state: RoomState;
  role: ReturnType<typeof selectRole>;
  /** The four-letter room code, shown on the room card. */
  code: string;
  /**
   * A fixed clock reading to draw the fuse still at, for previews. Without it the fuse runs live
   * from `performance.now()`.
   */
  now?: number;
  reducedMotion: boolean;
  /** The Holder's drawing surface, shown instead of the watcher canvas. */
  holderBoard: React.ReactNode;
  /** The result to show in the banner; null hides it. */
  banner: ResultView | null;
  /** Name of a new host, shown once. */
  hostNotice: string | null;
  /** Three-second notice shown to everyone after `power_up_applied`, e.g. "Mo used Peek". */
  powerUpNotice?: string | null;
  /** Shown when the turn ends while the Holder's power-up dialog was open. */
  burntNotice?: string | null;
  /** Shown when a power-up proof is rejected (including late arrivals right after turn end). */
  powerUpAlert?: string | null;
  onChat: (text: string) => boolean;
  /** The pumpkin sound engine, shared with the room's Sound button. */
  roomSound: RoomSound;
  className?: string;
}

function outcomeOf(state: RoomState): BalloonOutcome {
  if (state.turn?.endedAt == null) return "running";
  return state.result?.outcome === "timed_out" ? "popped" : "passed";
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <li className="inline-flex min-h-6 items-center rounded-[12px_5px_11px_6px] border-2 border-border bg-card px-2 text-xs font-bold">
      {children}
    </li>
  );
}

/**
 * The match: room card with the players, tombstones and things that count on the left; the turn
 * sticker, the pumpkin fuse and the canvas in the middle (tools for the Holder, the live drawing
 * for watchers); room chat on the right.
 */
export function MatchScreen({
  state,
  role,
  code,
  now,
  reducedMotion,
  holderBoard,
  banner,
  hostNotice,
  powerUpNotice,
  burntNotice,
  powerUpAlert,
  onChat,
  roomSound,
  className,
}: MatchScreenProps) {
  const { turn, settings } = state;
  const holder = state.players.find((p) => p.id === turn?.holderId);
  const maxHearts = settings?.maxLives ?? 3;
  const chatOn = settings?.chatEnabled !== false;
  const outcome = outcomeOf(state);

  // Pumpkin sound follows the dig's sound setting. The engine is owned by RoomScreen.
  const [soundOn] = useSoundSetting();
  useEffect(() => {
    roomSound.setEnabled(soundOn);
  }, [roomSound, soundOn]);

  // Ticks stop while the tab is hidden and restart when it shows again.
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const onChange = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  const liveNow = useFuseNow(now === undefined ? turn : null, reducedMotion);
  const share = turn ? fuseShare(turn, now ?? liveNow) : 0;
  const stage: BalloonStage = balloonStage(share);
  const ticking = outcome === "running" && visible && turn != null;
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => roomSound.tick(), TICK_GAP_MS[stage]);
    return () => clearInterval(id);
  }, [roomSound, ticking, stage]);

  // The explosion plays once per turn; `burstDoneSeq` records the turn whose burst has finished.
  const [burstDoneSeq, setBurstDoneSeq] = useState<number | null>(null);

  if (!turn) {
    return (
      <p role="status" className="m-0 font-heading text-2xl">
        Lighting the fuse...
      </p>
    );
  }

  const holderName = holder ? clampHandle(holder.handle) : null;
  const bursting = outcome === "popped" && !reducedMotion && burstDoneSeq !== turn.seq;
  const hintBox = (
    <ThingsThatCount
      classes={turn.classes}
      guessLabel={state.guess?.label ?? null}
      used={state.tombstones}
      collapsible={false}
    />
  );

  return (
    <div
      className={cn(
        "flex flex-col gap-3 min-[700px]:grid min-[700px]:grid-cols-[220px_minmax(0,1fr)] min-[700px]:items-start min-[700px]:gap-5",
        chatOn && "min-[1180px]:grid-cols-[240px_minmax(0,1fr)_280px]",
        className,
      )}
    >
      <aside className="relative z-10 order-2 flex min-w-0 flex-col gap-3.5 min-[700px]:order-none">
        <StickerCard role="region" aria-label="Players" className="gap-2.5 px-3.5 py-3.5">
          <h2 className="m-0 font-heading text-2xl leading-tight">Room {code}</h2>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            <Tag>Code {code}</Tag>
            <Tag>{settings?.visibility === "private" ? "Private" : "Public"}</Tag>
            <Tag>{maxHearts} hearts</Tag>
            {settings ? <Tag>{settings.fuseSeconds} s fuse</Tag> : null}
          </ul>
          <PlayerRoster
            players={state.players}
            holderId={turn.holderId}
            selfId={state.selfId}
            maxHearts={maxHearts}
          />
        </StickerCard>
        <StickerCard className="gap-2 px-3.5 py-3">
          <TombstoneList tombstones={state.tombstones} />
        </StickerCard>
        <div className="hidden min-[1180px]:block">{hintBox}</div>
      </aside>

      <div className="flex min-w-0 flex-col gap-3">
        {hostNotice ? (
          <p
            role="status"
            className="m-0 w-fit rounded-lg border-2 border-border bg-secondary px-3 py-1.5 text-sm"
          >
            {hostNotice} is the new host.
          </p>
        ) : null}
        <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-2">
          {role.isHolder ? (
            <p className="m-0 -rotate-3 rounded-[14px_22px_12px_20px] border-4 border-border bg-mode-daily px-5 pt-1 pb-2 font-heading text-5xl leading-none text-mode-daily-ink shadow-[4px_5px_0_var(--color-shadow)] min-[700px]:text-6xl">
              Your turn!
            </p>
          ) : (
            <p className="m-0 -rotate-2 rounded-[14px_22px_12px_20px] border-3 border-border bg-card px-4 pt-1 pb-1.5 font-heading text-3xl leading-tight shadow-[3px_4px_0_var(--color-shadow)]">
              {role.isSpectator
                ? "Watching"
                : holderName
                  ? `${holderName} is drawing.`
                  : "Waiting for the drawer."}
            </p>
          )}
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="m-0 font-heading text-2xl leading-tight text-balance">
              <span className="underline decoration-mode-daily decoration-[5px] underline-offset-[3px] [text-decoration-skip-ink:none]">
                {turn.prompt}
              </span>
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              {role.isHolder
                ? "When the Ghost says it, tap Pass it. Don't wait for the pop."
                : "Watch the strokes and the Ghost's guess. Your turn may be next."}
            </p>
          </div>
        </div>
        {state.categoryPrompt ? (
          <p role="status" className="m-0 text-sm text-muted-foreground">
            New category: {state.categoryPrompt}
          </p>
        ) : null}
        {powerUpNotice ? (
          <p
            role="status"
            aria-live="polite"
            className="m-0 w-fit rounded-lg border-2 border-border bg-secondary px-3 py-1.5 text-sm font-bold text-brand-purple-ink"
          >
            {powerUpNotice}
          </p>
        ) : null}
        {burntNotice ? (
          <p
            role="alert"
            className="m-0 w-fit rounded-lg border-2 border-dashed border-border bg-secondary px-3 py-1.5 text-sm font-bold text-destructive"
          >
            {burntNotice}
          </p>
        ) : null}
        {powerUpAlert ? (
          <p
            role="alert"
            className="m-0 w-fit rounded-lg border-2 border-dashed border-border bg-secondary px-3 py-1.5 text-sm font-bold text-destructive"
          >
            {powerUpAlert}
          </p>
        ) : null}
        {banner ? <TurnResult result={banner} /> : null}

        <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:items-start min-[900px]:gap-4">
          <div className="flex shrink-0 flex-col items-center gap-3 min-[900px]:w-[280px]">
            <div
              data-pumpkin-stage
              className="pointer-events-none relative z-0 flex h-[200px] w-full items-center justify-center min-[900px]:h-[340px]"
            >
              {outcome === "popped" && !reducedMotion ? (
                bursting ? (
                  <div className="absolute top-1/2 left-1/2 size-[150px] -translate-1/2 min-[900px]:size-[210px]">
                    <PumpkinBurst
                      key={turn.seq}
                      seq={turn.seq}
                      startScale={balloonScale(1, false)}
                      sound={roomSound}
                      onDone={() => setBurstDoneSeq(turn.seq)}
                    />
                  </div>
                ) : null
              ) : (
                <FuseBalloon
                  share={share}
                  fuseMs={turn.fuseMs}
                  seq={turn.seq}
                  outcome={outcome}
                  reducedMotion={reducedMotion}
                  startedAt={now === undefined ? turn.startedAt : undefined}
                />
              )}
            </div>
            <div className="relative z-10 min-[1180px]:hidden">
              <ThingsThatCount
                classes={turn.classes}
                guessLabel={state.guess?.label ?? null}
                used={state.tombstones}
                collapsible
              />
            </div>
          </div>

          <div className="relative z-10 flex min-w-0 flex-1 flex-col gap-3">
            {role.isHolder ? (
              holderBoard
            ) : (
              <>
                <StaticCanvas
                  strokes={state.remote.strokes}
                  pen={holder?.pen}
                  fill
                  className="mx-auto min-[1180px]:max-w-[calc((100dvh-440px)*4/3)]"
                />
                <div className="flex min-h-15 items-center justify-center">
                  <GuessBubble guess={state.guess} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {chatOn ? (
        <ChatPanel
          lines={state.chat}
          selfId={state.selfId}
          onSend={onChat}
          className="relative z-10 order-3 min-[700px]:col-span-2 min-[1180px]:col-span-1 min-[1180px]:h-[calc(100dvh-152px)] min-[1180px]:min-h-[520px]"
        />
      ) : null}
    </div>
  );
}
