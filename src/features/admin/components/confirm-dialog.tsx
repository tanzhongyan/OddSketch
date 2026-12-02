"use client";

import { useEffect, useState } from "react";
import { Button } from "~/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import { isValidReason, ReasonField } from "./reason-field";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  targetName: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  requireReason?: boolean;
  pending?: boolean;
  error?: string | null;
  onConfirm: (reason: string) => void;
}

/**
 * Confirmation modal for sensitive admin actions (delete, hide, close, kick, ban, retire, revoke).
 * Names the target explicitly and optionally requires a 10–200 char audit Reason.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  targetName,
  description,
  confirmLabel,
  destructive = true,
  requireReason = false,
  pending = false,
  error = null,
  onConfirm,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) {
      setReason("");
    }
  }, [open]);

  const canConfirm = !pending && (!requireReason || isValidReason(reason));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-3 border-border bg-card sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border-2 border-border bg-secondary px-3 py-2 text-sm">
          <span className="font-bold text-muted-foreground">Target: </span>
          <span className="font-bold text-foreground">{targetName}</span>
        </div>

        {requireReason ? (
          <ReasonField value={reason} onChange={setReason} disabled={pending} />
        ) : null}

        {error ? (
          <p role="alert" className="m-0 text-sm font-bold text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
            className="min-h-10 border-2 border-border bg-card px-4 font-bold"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            disabled={!canConfirm}
            onClick={() => onConfirm(reason.trim())}
            className="min-h-10 border-2 border-border px-4 font-bold"
          >
            {pending ? "Working..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
