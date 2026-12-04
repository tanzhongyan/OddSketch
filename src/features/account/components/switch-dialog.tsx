"use client";

import {
  chooseStay,
  chooseSwitch,
  type GuestProgress,
  type SwitchPlayer,
  type SwitchProvider,
  useSwitchDialog,
} from "~/features/auth";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";

const PROVIDER_LABEL: Record<SwitchProvider, string> = { google: "Google", email: "email" };

const count = (value: number) => value.toLocaleString("en");
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** "Your guest progress (40 pts, 1 dig) will be added to it." */
export function progressLine(progress: GuestProgress | null): string {
  if (!progress) return "Your guest progress will be added to it.";
  return `Your guest progress (${count(progress.points)} pts, ${plural(progress.digs, "dig", "digs")}) will be added to it.`;
}

export type SwitchStage = "conflict" | "choosing" | "unfinished";

/** The dialog's words for one stage. */
export function switchCopy(
  stage: SwitchStage,
  provider: SwitchProvider,
  progress: GuestProgress | null,
): { title: string; safe: string | null; ask: string; confirm: string; pending: string } {
  if (stage === "unfinished") {
    return {
      title: "Your switch didn't finish",
      safe: "Your guest progress is safe.",
      ask: `Finish the switch? ${progressLine(progress)}`,
      confirm: "Finish switch",
      pending: "Switching...",
    };
  }
  const label = PROVIDER_LABEL[provider];
  return {
    title:
      stage === "conflict"
        ? `That ${label} account already has a player`
        : "That account already has a player",
    safe: null,
    ask: `Switch to it? ${progressLine(progress)}`,
    confirm: "Switch",
    pending: stage === "conflict" ? `Opening ${label}...` : "Switching...",
  };
}

export interface SwitchDialogViewProps {
  open: boolean;
  /** `conflict`: before the provider trip, so the player is not known yet. */
  stage: SwitchStage;
  provider: SwitchProvider;
  player: SwitchPlayer | null;
  progress: GuestProgress | null;
  pending: boolean;
  error: string | null;
  onSwitch: () => void;
  onStay: () => void;
}

/** The one question before a guest moves into an existing player: Switch or Stay a guest. */
export function SwitchDialogView({
  open,
  stage,
  provider,
  player,
  progress,
  pending,
  error,
  onSwitch,
  onStay,
}: SwitchDialogViewProps) {
  const conflict = stage === "conflict";
  const copy = switchCopy(stage, provider, progress);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onStay();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="gap-3 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card p-5 text-base text-card-foreground shadow-[4px_5px_0_var(--color-shadow)] ring-0 sm:max-w-md"
      >
        <DialogTitle className="m-0 font-heading text-3xl leading-tight font-normal text-balance">
          {copy.title}
        </DialogTitle>
        <DialogDescription
          render={<div />}
          className="m-0 flex flex-col gap-2 text-base text-card-foreground"
        >
          {copy.safe ? <span className="block font-bold text-pretty">{copy.safe}</span> : null}
          {conflict ? null : (
            <span className="block rounded-[10px_14px_8px_12px] bg-secondary px-3 py-2">
              {player ? (
                <>
                  <b className="font-bold">{player.handle}</b>,{" "}
                  <span className="font-pixel text-xl">{count(player.points)}</span> pts.
                </>
              ) : (
                "Loading that player..."
              )}
            </span>
          )}
          <span className="block text-pretty">{copy.ask}</span>
          <span className="block text-sm text-pretty text-muted-foreground">
            Days that player already dug keep their own dig.
          </span>
        </DialogDescription>
        {error ? (
          <p role="alert" className="m-0 font-bold text-error">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <CrayonButton tone="secondary" disabled={pending} onClick={onStay}>
            Stay a guest
          </CrayonButton>
          <CrayonButton tone="draw" disabled={pending} onClick={onSwitch}>
            {pending ? copy.pending : copy.confirm}
          </CrayonButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The shared switch dialog, mounted once by the header account menu for every surface. */
export function SwitchDialog() {
  const state = useSwitchDialog();
  if (!state.open) return null;
  return (
    <SwitchDialogView
      open
      stage={state.stage}
      provider={state.provider}
      player={state.player}
      progress={state.progress}
      pending={state.pending}
      error={state.error}
      onSwitch={() => void chooseSwitch()}
      onStay={() => void chooseStay()}
    />
  );
}
