"use client";

import { defaultSettings, type RoomSettings } from "@repo/shared/contract";
import { useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/shared/components/ui/dialog";
import type { CreateRoomState } from "../hooks/use-create-room";
import type { RoomCategory } from "../lib/categories";
import { PUBLIC_CAP_MESSAGE } from "../lib/lobby-rules";
import { RoomSettingsForm } from "./room-settings-form";

export interface CreateRoomDialogProps {
  categories: readonly RoomCategory[];
  state: CreateRoomState;
  onCreate: (settings: RoomSettings) => void;
  onDismissCap?: () => void;
  defaultOpen?: boolean;
}

/** The create-room form, built from the settings bounds. Shows the retry time or public cap offer. */
export function CreateRoomDialog({
  categories,
  state,
  onCreate,
  onDismissCap,
  defaultOpen,
}: CreateRoomDialogProps) {
  const [settings, setSettings] = useState(() => defaultSettings(categories.map((c) => c.id)));
  const pending = state.status === "pending";
  return (
    <Dialog
      defaultOpen={defaultOpen}
      onOpenChange={(open) => {
        if (!open) onDismissCap?.();
      }}
    >
      <DialogTrigger render={<CrayonButton tone="multiplayer" size="lg" />}>
        Create a room
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl">
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-2xl">Create a room</DialogTitle>
          <DialogDescription>Pick the rules. You can change them in the lobby.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <RoomSettingsForm
            settings={settings}
            editable
            compactCategories
            categories={categories}
            onChange={setSettings}
          />
        </div>
        <div className="flex shrink-0 flex-col gap-3 border-t-2 border-border/30 pt-3">
          {state.status === "cap_reached" ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-[14px_20px_12px_18px] border-3 border-border bg-secondary p-4 text-card-foreground"
            >
              <p className="m-0 font-bold text-destructive">{PUBLIC_CAP_MESSAGE}</p>
              <div className="flex flex-wrap gap-3">
                <CrayonButton
                  tone="multiplayer"
                  disabled={pending}
                  onClick={() => {
                    const next: RoomSettings = { ...settings, visibility: "private" };
                    setSettings(next);
                    onCreate(next);
                  }}
                >
                  Make it private
                </CrayonButton>
                <CrayonButton tone="secondary" disabled={pending} onClick={() => onDismissCap?.()}>
                  Cancel
                </CrayonButton>
              </div>
            </div>
          ) : null}
          {state.status === "error" ? (
            <p role="alert" className="m-0 text-destructive">
              {state.message}
              {state.retryAfterSeconds !== null
                ? ` Retry in ${state.retryAfterSeconds} seconds.`
                : ""}
            </p>
          ) : null}
          <CrayonButton
            tone="multiplayer"
            disabled={pending}
            onClick={() => onCreate(settings)}
            className="self-start"
          >
            {pending ? "Creating..." : "Create room"}
          </CrayonButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
