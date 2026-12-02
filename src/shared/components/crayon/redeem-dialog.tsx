"use client";

import type { ComponentProps } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import { cn } from "~/shared/lib/utils";
import { CrayonButton } from "./crayon-button";

/** What a redeem takes: a price in points, today's free grant or one held unit. */
export type RedeemCost =
  | { kind: "points"; price: number }
  | { kind: "free" }
  | { kind: "held"; held: number };

export type RedeemStatus = "idle" | "pending" | "error";

export interface RedeemPanelProps {
  /** The reward's name, such as "Peek" or "Washi Tape". */
  reward: string;
  /** The effect line or the catalogue description. */
  detail: string;
  cost: RedeemCost;
  balance: number;
  status: RedeemStatus;
  /** Shown with `role="alert"` while `status` is `error`; Redeem stays enabled for a retry. */
  error?: string;
  onRedeem(): void;
  onCancel(): void;
}

export interface RedeemDialogProps extends RedeemPanelProps {
  open: boolean;
  /** `sheet` opens as a bottom sheet under 700 px, so the top half of the screen stays in view. */
  placement?: "center" | "sheet";
  /** Target element that receives focus when the dialog closes or cancels. */
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
}

const count = (value: number) => value.toLocaleString("en");

/** The question the dialog asks for one cost. */
export function redeemTitle(reward: string, cost: RedeemCost): string {
  switch (cost.kind) {
    case "points":
      return `Redeem ${count(cost.price)} points for ${reward}?`;
    case "free":
      return `Redeem today's free ${reward}?`;
    case "held":
      return `Redeem 1 of your ${count(cost.held)} held ${reward}?`;
  }
}

/** Points still missing for a points cost; 0 for a free or held cost. */
function shortfallOf(cost: RedeemCost, balance: number): number {
  return cost.kind === "points" ? Math.max(0, cost.price - balance) : 0;
}

/** The dialog body: the question, the detail line, the balance line, the error and two buttons. */
export function RedeemPanel({
  reward,
  detail,
  cost,
  balance,
  status,
  error,
  onRedeem,
  onCancel,
}: RedeemPanelProps) {
  const pending = status === "pending";
  const short = shortfallOf(cost, balance);
  return (
    <>
      <DialogTitle className="m-0 font-heading text-3xl leading-tight font-normal text-balance">
        {redeemTitle(reward, cost)}
      </DialogTitle>
      <DialogDescription className="m-0 text-base text-pretty text-muted-foreground">
        {detail}
      </DialogDescription>
      {cost.kind === "points" ? (
        short > 0 ? (
          <p className="m-0 font-bold">Need {count(short)} more points</p>
        ) : (
          <p className="m-0">
            Balance after:{" "}
            <b className="font-pixel text-xl" data-testid="balance-after">
              {count(balance - cost.price)}
            </b>
          </p>
        )
      ) : null}
      {status === "error" && error ? (
        <p role="alert" className="m-0 font-bold text-error">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <CrayonButton tone="secondary" onClick={onCancel} disabled={pending}>
          Cancel
        </CrayonButton>
        <CrayonButton tone="draw" onClick={onRedeem} disabled={pending || short > 0}>
          {pending ? "Redeeming..." : "Redeem"}
        </CrayonButton>
      </div>
    </>
  );
}

const sheetClasses =
  "max-[699px]:top-auto max-[699px]:bottom-0 max-[699px]:max-h-[50dvh] max-[699px]:max-w-full max-[699px]:translate-y-0 max-[699px]:overflow-y-auto max-[699px]:rounded-b-none max-[699px]:border-b-0";

/**
 * The one confirmation for every points spend. It holds no key and calls no route: the caller
 * owns the redeem, its idempotency key and what an error does. Focus is trapped, Escape cancels
 * and focus returns to the control that opened it.
 */
export function RedeemDialog({
  open,
  placement = "center",
  finalFocus,
  ...panel
}: RedeemDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && panel.status !== "pending") panel.onCancel();
      }}
    >
      <DialogContent
        showCloseButton={false}
        finalFocus={finalFocus}
        overlayClassName={
          placement === "sheet" ? "supports-backdrop-filter:backdrop-blur-none" : undefined
        }
        className={cn(
          "gap-3 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card p-5 text-base text-card-foreground shadow-[4px_5px_0_var(--color-shadow)] ring-0 sm:max-w-md",
          placement === "sheet" && sheetClasses,
        )}
      >
        <RedeemPanel {...panel} />
      </DialogContent>
    </Dialog>
  );
}
