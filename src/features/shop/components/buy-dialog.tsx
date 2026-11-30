"use client";

import { useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import type { Cosmetic } from "../ports";
import { afterBalance, createKeySource } from "../view-model";
import { ItemArt } from "./item-art";

export interface BuyPanelProps {
  item: Cosmetic;
  price: number;
  balance: number;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The body of the confirm dialog: what is bought, for how much and what is left. */
export function BuyPanel({
  item,
  price,
  balance,
  pending,
  error,
  onConfirm,
  onCancel,
}: BuyPanelProps) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-2xl">Buy {item.name}?</DialogTitle>
        <DialogDescription className="text-base">
          It costs {price.toLocaleString("en")} points. You will have{" "}
          <strong data-testid="balance-after">
            {afterBalance(price, balance).toLocaleString("en")}
          </strong>{" "}
          left.
        </DialogDescription>
      </DialogHeader>
      <div className="grid place-items-center">
        <ItemArt src={item.image} name={item.name} />
      </div>
      {error ? (
        <p role="alert" className="m-0 text-error">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <CrayonButton tone="primary" onClick={onCancel} disabled={pending} className="bg-card">
          Cancel
        </CrayonButton>
        <CrayonButton tone="daily" onClick={onConfirm} disabled={pending}>
          {pending ? "Buying..." : "Confirm"}
        </CrayonButton>
      </div>
    </>
  );
}

function KeyedPanel({
  onConfirm,
  ...props
}: Omit<BuyPanelProps, "onConfirm"> & { onConfirm: (idempotencyKey: string) => void }) {
  // Mounted only while the dialog is open: one key per open, reused on a retry, new after a reopen.
  const [keys] = useState(() => createKeySource(() => crypto.randomUUID()));
  return <BuyPanel {...props} onConfirm={() => onConfirm(keys.current())} />;
}

export interface BuyDialogProps {
  /** The item being bought, or null while the dialog is closed. */
  item: Cosmetic | null;
  balance: number;
  pending: boolean;
  error: string | null;
  onConfirm: (item: Cosmetic, idempotencyKey: string) => void;
  onClose: () => void;
}

/** The confirm step of a purchase. Focus is trapped, Escape closes and focus returns to Buy. */
export function BuyDialog({ item, balance, pending, error, onConfirm, onClose }: BuyDialogProps) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent showCloseButton={false} className="border-3 border-border">
        {item && item.pricePoints !== null ? (
          <KeyedPanel
            item={item}
            price={item.pricePoints}
            balance={balance}
            pending={pending}
            error={error}
            onConfirm={(key) => onConfirm(item, key)}
            onCancel={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
