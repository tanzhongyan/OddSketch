"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { linkProvider } from "~/features/auth";
import { SoundToggle } from "~/features/daily-dig";
import { DepthHintList, PeekPanel, PowerUpButton } from "~/features/power-ups";
import { PortsProvider, renameErrorMessage, useMe, useRename } from "~/features/shop";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { RedeemDialog } from "~/shared/components/crayon/redeem-dialog";
import { useDockHidden } from "~/shared/hooks/use-floating-dock";
import { usePrefersReducedMotion } from "~/shared/hooks/use-reduced-motion";
import { useExpiring } from "../hooks/use-expiring";
import { useGhostRoom } from "../hooks/use-ghost-room";
import { useRoomPowerUp } from "../hooks/use-room-power-up";
import { roomCategories } from "../lib/categories";
import { roomErrorText } from "../lib/room-error-text";
import { createRoomSound } from "../lib/room-sound";
import { powerUpNoticeText } from "../realtime/room-state";
import { HolderBoard } from "./holder-board";
import { Lobby } from "./lobby";
import { MatchEnd } from "./match-end";
import { MatchScreen } from "./match-screen";
import { RoomNotice } from "./room-notice";

const categories = roomCategories();
const RESULT_BANNER_MS = 3000;
const HOST_NOTICE_MS = 4000;
const POWER_UP_NOTICE_MS = 3000;

/** `/rooms/[code]`: one socket from lobby to results, and the screen that fits the room's phase. */
export function RoomScreen({ code }: { code: string }) {
  return (
    <PortsProvider>
      <Room code={code} />
    </PortsProvider>
  );
}

function Room({ code }: { code: string }) {
  const me = useMe();
  const { state, store, available, missing, role } = useGhostRoom(
    code,
    me.isPending ? undefined : (me.data?.handle ?? null),
  );
  const rename = useRename();
  // The profile keeps the name for next time; the room shows it to everyone at once.
  const saveName = (name: string) =>
    rename.mutateAsync(name).then(
      ({ handle }) => {
        store?.rename(handle);
        return null;
      },
      (error: unknown) => renameErrorMessage(error),
    );
  const reducedMotion = usePrefersReducedMotion();
  const banner = useExpiring(state.result, state.result?.turnId, RESULT_BANNER_MS);
  const hostNotice = useExpiring(
    state.hostToast?.handle ?? null,
    state.hostToast?.id,
    HOST_NOTICE_MS,
  );
  const powerUpNotice = useExpiring(
    state.powerUpNotice ? powerUpNoticeText(state.powerUpNotice) : null,
    state.powerUpNotice?.id,
    POWER_UP_NOTICE_MS,
  );
  const powerUp = useRoomPowerUp({ code, state, role, store });
  const powerUpButtonRef = useRef<HTMLButtonElement>(null);
  const roomSound = useMemo(() => createRoomSound(), []);
  useEffect(() => {
    // Phones only start audio inside a user gesture. Any tap or key press in the room tries to
    // resume the context. This stays attached: while sound is off it does nothing.
    const unlock = () => roomSound.unlock();
    document.addEventListener("pointerdown", unlock);
    document.addEventListener("keydown", unlock);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
    };
  }, [roomSound]);
  const [origin, setOrigin] = useState("");
  const [leftResults, setLeftResults] = useState<string | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);

  const chat = (text: string) => store?.chat(text) ?? false;
  const playing = state.phase === "playing";
  useDockHidden(playing);

  const powerUpPanel =
    powerUp.activePanel === "peek" && powerUp.peekClass ? (
      <PeekPanel
        className={powerUp.peekClass}
        status={powerUp.peekStatus}
        file={powerUp.peekFile}
        onRetry={powerUp.retryPeek}
        onClose={powerUp.closePanel}
      />
    ) : powerUp.activePanel === "hint" ? (
      <DepthHintList rows={powerUp.hintList} onClose={powerUp.closePanel} />
    ) : null;

  let body: React.ReactNode;
  if (!available) {
    body = <RoomNotice kind="unavailable" />;
  } else if (state.status === "outdated") {
    body = <RoomNotice kind="outdated" onReload={() => window.location.reload()} />;
  } else if (missing || state.phase === "gone") {
    body = <RoomNotice kind="gone" />;
  } else if (state.phase === "connecting") {
    body = <RoomNotice kind="joining" />;
  } else if (state.phase === "ended" && state.end && leftResults !== state.end.matchId) {
    body = (
      <MatchEnd
        end={state.end}
        selfId={state.selfId}
        isGuest={role.me?.linked === false}
        onLink={() => void linkProvider("google")}
        onAgain={() => setLeftResults(state.end?.matchId ?? null)}
      />
    );
  } else if (state.phase === "playing" && store) {
    // The Holder's pen is the one equipped when they joined the room (room-machine adds it to playerSchema).
    const holderPen = state.players.find((p) => p.id === state.turn?.holderId)?.pen;
    body = (
      <>
        <MatchScreen
          state={state}
          role={role}
          code={code}
          reducedMotion={reducedMotion}
          banner={banner}
          hostNotice={hostNotice}
          powerUpNotice={powerUpNotice}
          burntNotice={powerUp.burntNotice}
          powerUpAlert={powerUp.rejectedAlert}
          onChat={chat}
          roomSound={roomSound}
          holderBoard={
            state.turn ? (
              <HolderBoard
                key={state.turn.turnId}
                store={store}
                turn={state.turn}
                pen={holderPen}
                tombstones={state.tombstones}
                rejectedCount={state.rejectedCount}
                powerUpSlot={
                  role.isHolder ? (
                    <PowerUpButton
                      offers={powerUp.offers}
                      used={powerUp.used}
                      usedLabel="Used this turn"
                      isLinked={powerUp.isLinked}
                      usesLeftToday={powerUp.usesLeftToday}
                      loading={powerUp.loading}
                      onPick={powerUp.pick}
                      buttonRef={powerUpButtonRef}
                    />
                  ) : null
                }
                powerUpPanel={powerUpPanel}
              />
            ) : null
          }
        />
        <RedeemDialog {...powerUp.dialogProps} finalFocus={powerUpButtonRef} />
      </>
    );
  } else {
    body = (
      <Lobby
        state={state}
        role={role}
        code={code}
        inviteUrl={`${origin}/rooms/${code}`}
        categories={categories}
        hostNotice={hostNotice}
        onReady={(ready) => store?.ready(ready)}
        onStart={() => store?.start()}
        onSettings={(settings) => store?.updateSettings(settings)}
        onChat={chat}
        onRename={saveName}
      />
    );
  }

  return (
    <main
      className="mx-auto flex w-full max-w-[1600px] flex-col gap-2.5 pb-10"
      onClickCapture={(event) => {
        // "Leave room" and "All rooms" link to /rooms. Tell the room first, so the seat frees at
        // once and the link still works without JavaScript.
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest('a[href="/rooms"]')) store?.leave();
      }}
    >
      <ModeHeader
        mode="multiplayer"
        title="Ghost Rooms"
        line={
          playing ? (
            <>
              <b className="text-foreground">Live room</b>
              <span className="max-[699px]:hidden">
                {" "}
                · Room {code} · pass the pumpkin before it pops
              </span>
            </>
          ) : (
            `Room ${code}`
          )
        }
        backHref="/rooms"
        backLabel={playing ? "Leave room" : "All rooms"}
        extra={
          <SoundToggle
            label="Sound"
            onToggle={(on) => {
              roomSound.setEnabled(on);
              if (on) roomSound.unlock();
            }}
          />
        }
      />
      <div className="flex flex-col gap-3 px-2.5 min-[700px]:px-6">
        {state.status === "reconnecting" ? <RoomNotice kind="reconnecting" /> : null}
        {state.error &&
        state.error !== "room_closed" &&
        state.error !== "room_full" &&
        !(state.error === "public_rooms_full" && state.phase === "lobby") ? (
          <p role="alert" className="m-0 text-destructive">
            {roomErrorText(state.error)}
          </p>
        ) : null}
        {body}
      </div>
    </main>
  );
}
