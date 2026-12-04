import type { RoomSettings } from "@repo/shared/contract";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";
import type { RoomCategory } from "../lib/categories";
import { PUBLIC_CAP_MESSAGE, startBlockerText } from "../lib/lobby-rules";
import { roomErrorText } from "../lib/room-error-text";
import type { RoomState, selectRole } from "../realtime/room-state";
import { ChangeName } from "./change-name";
import { ChatPanel } from "./chat-panel";
import { InviteLink } from "./invite-link";
import { PlayerSlot } from "./player-slot";
import { RoomSettingsForm } from "./room-settings-form";

export interface LobbyProps {
  state: RoomState;
  role: ReturnType<typeof selectRole>;
  code: string;
  inviteUrl: string;
  categories: readonly RoomCategory[];
  hostNotice: string | null;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onSettings: (settings: RoomSettings) => void;
  onChat: (text: string) => boolean;
  /** Saves the player's new name; resolves to the refusal to show, or null once saved. */
  onRename?: (name: string) => Promise<string | null>;
  className?: string;
}

export const WENT_PRIVATE_NOTICE =
  "Room went private after it emptied. Make it public to list it again.";

/** The lobby: code and invite link, the seats, settings (editable for the host) and a start button that says why it is off. */
export function Lobby({
  state,
  role,
  code,
  inviteUrl,
  categories,
  hostNotice,
  onReady,
  onStart,
  onSettings,
  onChat,
  onRename,
  className,
}: LobbyProps) {
  const { settings, players } = state;
  const seats = settings?.maxPlayers ?? 8;
  const blocker = startBlockerText(players, state.hostId);
  const me = role.me;
  const otherNames = players.filter((p) => p.id !== state.selfId).map((p) => p.handle);
  const refusal = state.renameRefusal
    ? { id: state.renameRefusal.id, text: roomErrorText(state.renameRefusal.code) }
    : null;

  return (
    <div
      className={cn(
        "flex flex-col gap-4 min-[700px]:grid min-[700px]:grid-cols-[320px_minmax(0,1fr)] min-[700px]:items-start min-[700px]:gap-5",
        settings?.chatEnabled !== false && "min-[1180px]:grid-cols-[340px_minmax(0,1fr)_300px]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-4">
        {hostNotice ? (
          <p
            role="status"
            className="m-0 rounded-lg border-2 border-border bg-secondary px-3 py-1.5 text-sm"
          >
            {hostNotice} is the new host.
          </p>
        ) : null}
        <StickerCard className="gap-3 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="m-0 font-heading text-3xl">Room {code}</h2>
            {settings ? (
              <LabelTag tilt="right">
                {settings.visibility === "public" ? "Public" : "Private"}
              </LabelTag>
            ) : null}
            {settings ? (
              <LabelTag tilt="left">Chat {settings.chatEnabled ? "on" : "off"}</LabelTag>
            ) : null}
          </div>
          <InviteLink url={inviteUrl} code={code} />
        </StickerCard>

        <StickerCard role="region" aria-label="Players" className="gap-2 py-4">
          <h3 className="m-0 font-heading text-2xl">
            Players {players.length} of {seats}
          </h3>
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0">
            {Array.from({ length: seats }, (_, i) => {
              const player = players[i] ?? null;
              const isSelf = player !== null && player.id === state.selfId;
              return (
                <PlayerSlot
                  key={player?.id ?? `open-${i}`}
                  player={player}
                  isHost={player?.id === state.hostId}
                  isSelf={isSelf}
                  action={
                    isSelf && onRename ? (
                      <ChangeName
                        current={player.handle}
                        taken={otherNames}
                        refusal={refusal}
                        onSave={onRename}
                      />
                    ) : null
                  }
                />
              );
            })}
          </ul>
        </StickerCard>

        <div className="flex flex-wrap items-center gap-3">
          {me ? (
            <CrayonButton tone="primary" aria-pressed={me.ready} onClick={() => onReady(!me.ready)}>
              Ready
            </CrayonButton>
          ) : null}
          {role.isHost ? (
            <>
              <CrayonButton tone="multiplayer" disabled={blocker !== null} onClick={onStart}>
                Start match
              </CrayonButton>
              {blocker ? <p className="m-0 text-sm text-muted-foreground">{blocker}</p> : null}
            </>
          ) : (
            <p className="m-0 text-sm text-muted-foreground">Waiting for the host to start.</p>
          )}
        </div>
      </div>

      {settings ? (
        <StickerCard className="gap-3 py-4">
          <h3 className="m-0 font-heading text-2xl">Settings</h3>
          {role.isHost && state.wentPrivateWhenEmpty && settings.visibility === "private" ? (
            <p className="m-0 text-sm text-muted-foreground">{WENT_PRIVATE_NOTICE}</p>
          ) : null}
          <RoomSettingsForm
            settings={settings}
            editable={role.isHost}
            categories={categories}
            minPlayers={players.length}
            visibilityError={state.error === "public_rooms_full" ? PUBLIC_CAP_MESSAGE : null}
            onChange={onSettings}
          />
        </StickerCard>
      ) : null}

      {settings?.chatEnabled === false ? null : (
        <ChatPanel
          lines={state.chat}
          selfId={state.selfId}
          onSend={onChat}
          className="min-[700px]:col-span-2 min-[1180px]:col-span-1 min-[1180px]:min-h-[420px]"
        />
      )}
    </div>
  );
}
