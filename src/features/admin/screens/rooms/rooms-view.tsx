"use client";

import type { AdminRoomView, LobbyCard } from "@repo/shared/contract";
import { DoorClosed, Heart, RefreshCw, Search, UserX } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { ConfirmDialog } from "../../components/confirm-dialog";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import type { ErrorInfo } from "../../lib/format";

/** Pure: normalizes room code input to 4 uppercase A-Z letters. */
export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 4);
}

/** Pure: derives display state ("open" | "full" | "mid-match") for a LobbyCard. */
export function roomCardState(card: LobbyCard): "open" | "full" | "mid-match" {
  if (card.phase !== "lobby") return "mid-match";
  if (card.playerCount >= card.maxPlayers) return "full";
  return "open";
}

export interface RoomsViewProps {
  rooms: readonly LobbyCard[];
  listLoading?: boolean;
  listRefreshing?: boolean;
  listError?: ErrorInfo | null;
  onRefresh: () => void;
  lookupCode: string;
  onLookupCodeChange: (code: string) => void;
  onLookupSubmit: (code: string) => void;
  inspectedCode: string | null;
  inspectedRoom: AdminRoomView | null;
  inspectorLoading?: boolean;
  inspectorError?: ErrorInfo | null;
  actionError?: string | null;
  closingRoom?: boolean;
  kickingPlayerId?: string | null;
  onCloseRoom: (code: string, reason: string) => void;
  onKickPlayer: (code: string, userId: string, reason: string) => void;
}

/** Presentational Rooms console screen (live public list + 4-letter lookup + close/kick). */
export function RoomsView({
  rooms,
  listLoading = false,
  listRefreshing = false,
  listError = null,
  onRefresh,
  lookupCode,
  onLookupCodeChange,
  onLookupSubmit,
  inspectedCode,
  inspectedRoom,
  inspectorLoading = false,
  inspectorError = null,
  actionError = null,
  closingRoom = false,
  kickingPlayerId = null,
  onCloseRoom,
  onKickPlayer,
}: RoomsViewProps) {
  const codeInputId = useId();
  const [closeOpen, setCloseOpen] = useState(false);
  const [kickTarget, setKickTarget] = useState<{ id: string; handle: string } | null>(null);

  const handleLookup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = normalizeRoomCode(lookupCode);
    if (clean.length === 4) {
      onLookupSubmit(clean);
    }
  };

  const columns: DataTableColumn<LobbyCard>[] = [
    {
      key: "room",
      header: "Room",
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-bold">{row.name}</span>
          <span className="font-mono text-xs text-muted-foreground">
            {row.code} · Host: {row.hostHandle}
          </span>
        </div>
      ),
    },
    {
      key: "players",
      header: "Players",
      align: "right",
      cell: (row) => (
        <span className="font-mono font-bold">
          {row.playerCount} / {row.maxPlayers}
        </span>
      ),
    },
    {
      key: "state",
      header: "State",
      cell: (row) => {
        const state = roomCardState(row);
        return (
          <Badge
            variant={state === "mid-match" ? "default" : "secondary"}
            className="border border-border font-bold"
          >
            {state}
          </Badge>
        );
      },
    },
    {
      key: "pool",
      header: "Themes",
      align: "right",
      cell: (row) => <span className="font-mono">{row.poolSize}</span>,
    },
    {
      key: "action",
      header: "Inspect",
      align: "right",
      cell: (row) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onLookupSubmit(row.code)}
          className="min-h-9 border-2 border-border bg-card font-bold"
        >
          Inspect
        </Button>
      ),
    },
  ];

  const hostPlayer = inspectedRoom?.players.find((p) => p.id === inspectedRoom.hostId);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Live rooms</h1>
          <p className="m-0 text-base text-muted-foreground">
            Public lobby rooms refresh every 10 seconds. Look up any public or private room by its
            4-letter code. Chat and strokes are never exposed here.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          disabled={listRefreshing}
          onClick={onRefresh}
          className="min-h-10 border-2 border-border bg-card px-4 font-bold"
        >
          <RefreshCw
            aria-hidden="true"
            className={listRefreshing ? "size-4 animate-spin" : "size-4"}
          />
          <span>{listRefreshing ? "Refreshing..." : "Refresh now"}</span>
        </Button>
      </header>

      <form onSubmit={handleLookup} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Label
            htmlFor={codeInputId}
            className="text-xs font-bold text-muted-foreground uppercase"
          >
            Room code lookup (public or private)
          </Label>
          <Input
            id={codeInputId}
            value={lookupCode}
            maxLength={4}
            placeholder="ABCD"
            onChange={(e) => onLookupCodeChange(normalizeRoomCode(e.target.value))}
            className="h-10 w-40 border-2 border-border bg-card font-mono text-base font-bold tracking-widest uppercase"
          />
        </div>
        <Button
          type="submit"
          disabled={normalizeRoomCode(lookupCode).length !== 4}
          className="min-h-10 border-2 border-border px-4 font-bold"
        >
          <Search aria-hidden="true" className="size-4" />
          <span>Look up</span>
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_420px]">
        <section aria-labelledby="public-rooms-heading" className="flex flex-col gap-3">
          <h2 id="public-rooms-heading" className="m-0 font-heading text-3xl">
            Public lobby ({rooms.length})
          </h2>
          <DataTable
            caption="Public live rooms"
            columns={columns}
            rows={rooms}
            rowKey={(row) => row.code}
            loading={listLoading}
            error={listError}
            onRetry={onRefresh}
            emptyTitle="No public rooms open"
            emptyDescription="Open public rooms appear here automatically, or look up a private room by code."
          />
        </section>

        <section aria-labelledby="room-inspector-heading" className="flex flex-col gap-3">
          <h2 id="room-inspector-heading" className="m-0 font-heading text-3xl">
            Room inspector
          </h2>

          {actionError ? (
            <p
              role="alert"
              className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
            >
              {actionError}
            </p>
          ) : null}

          {inspectorError ? (
            <StickerCard variant="dashed" role="alert" className="gap-2 py-4">
              <p className="m-0 font-bold text-destructive">{inspectorError.message}</p>
              {inspectorError.requestId ? (
                <p className="m-0 font-mono text-xs text-muted-foreground">
                  Request ID: {inspectorError.requestId}
                </p>
              ) : null}
            </StickerCard>
          ) : null}

          {inspectorLoading && !inspectedRoom ? (
            <output className="flex flex-col gap-3" aria-busy="true" aria-label="Loading room">
              <Skeleton className="h-44 rounded-xl" />
            </output>
          ) : !inspectedRoom ? (
            <StickerCard variant="dashed" role="status" className="gap-1 py-6 text-center">
              <p className="m-0 font-heading text-2xl">
                {inspectedCode ? `Room ${inspectedCode} not loaded` : "Select a room"}
              </p>
              <p className="m-0 text-sm text-muted-foreground">
                Pick a room from the lobby or enter a 4-letter code above.
              </p>
            </StickerCard>
          ) : (
            <StickerCard className="gap-4 py-5">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/30 pb-3">
                <div>
                  <h3 className="m-0 font-heading text-3xl">{inspectedRoom.name}</h3>
                  <p className="m-0 font-mono text-sm font-bold text-muted-foreground">
                    Code {inspectedRoom.code} · Phase: {inspectedRoom.phase}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={closingRoom}
                  onClick={() => setCloseOpen(true)}
                  className="min-h-10 border-2 border-border px-3 font-bold"
                >
                  <DoorClosed aria-hidden="true" className="size-4" />
                  <span>Close room</span>
                </Button>
              </div>

              <dl className="m-0 grid grid-cols-2 gap-3 rounded-lg border border-border/40 bg-secondary/50 p-3 text-xs">
                <div>
                  <dt className="font-bold text-muted-foreground uppercase">Host</dt>
                  <dd className="m-0 font-bold text-foreground">
                    {hostPlayer?.handle ?? inspectedRoom.hostId.slice(0, 8)}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-muted-foreground uppercase">Visibility</dt>
                  <dd className="m-0 font-bold text-foreground">
                    {inspectedRoom.settings.visibility}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-muted-foreground uppercase">Max players</dt>
                  <dd className="m-0 font-mono font-bold text-foreground">
                    {inspectedRoom.settings.maxPlayers}
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-muted-foreground uppercase">Lives / Fuse</dt>
                  <dd className="m-0 font-mono font-bold text-foreground">
                    {inspectedRoom.settings.startingLives}/{inspectedRoom.settings.maxLives} lives ·{" "}
                    {inspectedRoom.settings.fuseSeconds}s
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2">
                <h4 className="m-0 text-sm font-bold text-muted-foreground uppercase">
                  Players ({inspectedRoom.players.length})
                </h4>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {inspectedRoom.players.map((player) => (
                    <li
                      key={player.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border-2 border-border/50 bg-secondary/40 px-3 py-2"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-bold text-foreground">{player.handle}</span>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 font-mono font-bold">
                            <Heart aria-hidden="true" className="size-3.5 text-destructive" />
                            {player.hearts}
                          </span>
                          <Badge variant="outline" className="h-4 border-border px-1.5 text-[10px]">
                            {player.linked ? "Linked" : "Guest"}
                          </Badge>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={kickingPlayerId === player.id}
                        onClick={() => setKickTarget({ id: player.id, handle: player.handle })}
                        className="min-h-9 border-2 border-border font-bold"
                      >
                        <UserX aria-hidden="true" className="size-3.5" />
                        <span>Kick</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            </StickerCard>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={closeOpen}
        onOpenChange={setCloseOpen}
        title="Close live room"
        targetName={inspectedRoom ? `${inspectedRoom.name} (${inspectedRoom.code})` : ""}
        description="Closes every socket immediately and records no match results."
        confirmLabel="Close room"
        requireReason
        pending={closingRoom}
        onConfirm={(reason) => {
          if (!inspectedRoom) return;
          onCloseRoom(inspectedRoom.code, reason);
          setCloseOpen(false);
        }}
      />

      <ConfirmDialog
        open={kickTarget !== null}
        onOpenChange={(open) => {
          if (!open) setKickTarget(null);
        }}
        title="Kick player from room"
        targetName={kickTarget ? `${kickTarget.handle} (${inspectedRoom?.code ?? ""})` : ""}
        description="Disconnects the player and bars them from rejoining this room."
        confirmLabel="Kick player"
        requireReason
        pending={Boolean(kickingPlayerId)}
        onConfirm={(reason) => {
          if (!inspectedRoom || !kickTarget) return;
          onKickPlayer(inspectedRoom.code, kickTarget.id, reason);
          setKickTarget(null);
        }}
      />
    </div>
  );
}
