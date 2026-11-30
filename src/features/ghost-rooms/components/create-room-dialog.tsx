"use client";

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
import { defaultRoomSettings, type RoomSettings } from "../room-protocol";
import { RoomSettingsForm } from "./room-settings-form";

export interface CreateRoomDialogProps {
  categories: readonly RoomCategory[];
  state: CreateRoomState;
  onCreate: (settings: RoomSettings) => void;
  defaultOpen?: boolean;
}

/** The create-room form, built from the settings bounds. Shows the retry time after a rate limit. */
export function CreateRoomDialog({
  categories,
  state,
  onCreate,
  defaultOpen,
}: CreateRoomDialogProps) {
  const [settings, setSettings] = useState(() => defaultRoomSettings(categories.map((c) => c.id)));
  const pending = state.status === "pending";
  return (
    <Dialog defaultOpen={defaultOpen}>
      <DialogTrigger render={<CrayonButton tone="multiplayer" size="lg" />}>
        Create a room
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">Create a room</DialogTitle>
          <DialogDescription>Pick the rules. You can change them in the lobby.</DialogDescription>
        </DialogHeader>
        <RoomSettingsForm
          settings={settings}
          editable
          categories={categories}
          onChange={setSettings}
        />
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
      </DialogContent>
    </Dialog>
  );
}
