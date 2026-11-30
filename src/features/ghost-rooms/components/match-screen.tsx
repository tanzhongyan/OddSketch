import type * as React from "react";
import { StaticCanvas } from "~/features/canvas-engine";
import { GuessBubble } from "~/shared/components/crayon/guess-bubble";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import {
  fuseShare,
  type ResultView,
  type RoomState,
  type selectRole,
} from "../realtime/room-state";
import { ChatPanel } from "./chat-panel";
import { type BalloonOutcome, FuseBalloon } from "./fuse-balloon";
import { PlayerRing } from "./player-ring";
import { TombstoneList } from "./tombstone-list";
import { TurnResult } from "./turn-result";

export interface MatchScreenProps {
  state: RoomState;
  role: ReturnType<typeof selectRole>;
  /** Local clock reading for the fuse; `performance.now()` in the app. */
  now: number;
  reducedMotion: boolean;
  /** The Holder's drawing surface, shown instead of the watcher canvas. */
  holderBoard: React.ReactNode;
  /** The result to show in the banner; null hides it. */
  banner: ResultView | null;
  /** Name of a new host, shown once. */
  hostNotice: string | null;
  onChat: (text: string) => boolean;
  className?: string;
}

function outcomeOf(state: RoomState): BalloonOutcome {
  if (state.turn?.endedAt == null) return "running";
  return state.result?.outcome === "timed_out" ? "popped" : "passed";
}

/** The match screen: ring and fuse, the canvas (live for watchers, tools for the Holder), tombstones and chat. */
export function MatchScreen({
  state,
  role,
  now,
  reducedMotion,
  holderBoard,
  banner,
  hostNotice,
  onChat,
  className,
}: MatchScreenProps) {
  const { turn, settings } = state;
  const holder = state.players.find((p) => p.id === turn?.holderId);
  const maxHearts = settings?.maxLives ?? 3;
  const chatOn = settings?.chatEnabled !== false;

  if (!turn) {
    return (
      <p role="status" className="m-0 font-heading text-2xl">
        Lighting the fuse...
      </p>
    );
  }

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {hostNotice ? (
        <p
          role="status"
          className="m-0 rounded-lg border-2 border-border bg-secondary px-3 py-1.5 text-sm"
        >
          {hostNotice} is the new host.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="m-0 font-heading text-2xl text-balance">{turn.prompt}</h2>
        {role.isHolder ? <LabelTag tilt="right">Your turn!</LabelTag> : null}
        {role.isSpectator ? <LabelTag tilt="right">Watching</LabelTag> : null}
      </div>
      {state.categoryPrompt ? (
        <p role="status" className="m-0 text-sm text-muted-foreground">
          New category: {state.categoryPrompt}
        </p>
      ) : null}
      {banner ? <TurnResult result={banner} /> : null}

      <div className="grid gap-4 min-[900px]:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <PlayerRing
          players={state.players}
          holderId={turn.holderId}
          selfId={state.selfId}
          maxHearts={maxHearts}
          className="max-w-xs min-[900px]:max-w-none"
        >
          <FuseBalloon
            share={fuseShare(turn, now)}
            fuseMs={turn.fuseMs}
            outcome={outcomeOf(state)}
            reducedMotion={reducedMotion}
          />
        </PlayerRing>

        <div className="flex min-w-0 flex-col gap-3">
          {role.isHolder ? (
            holderBoard
          ) : (
            <>
              <StaticCanvas strokes={state.remote.strokes} />
              <p className="m-0 text-sm text-muted-foreground">
                {holder ? `${clampHandle(holder.handle)} is drawing.` : "Waiting for the drawer."}
              </p>
              <GuessBubble guess={state.guess} />
            </>
          )}
        </div>
      </div>

      <div className={cn("grid gap-4", chatOn && "min-[700px]:grid-cols-2")}>
        <StickerCard className="gap-2 py-3">
          <TombstoneList tombstones={state.tombstones} />
        </StickerCard>
        {chatOn ? <ChatPanel lines={state.chat} selfId={state.selfId} onSend={onChat} /> : null}
      </div>
    </div>
  );
}
