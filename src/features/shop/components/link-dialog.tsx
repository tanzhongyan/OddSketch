"use client";

import { useSignIn } from "~/features/auth";
import { LinkCtaView } from "~/shared/components/crayon/link-cta";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";

/** The "Save your bones" modal a guest sees on Redeem. */
export function LinkDialog({
  open,
  onClose,
  redirectTo,
}: {
  open: boolean;
  onClose: () => void;
  /** Where the sign-in returns to, so the redeem can resume. */
  redirectTo: () => string;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent showCloseButton className="border-3 border-border">
        <DialogTitle className="sr-only">Link an account to redeem</DialogTitle>
        <DialogDescription className="sr-only">
          Redeeming needs a linked account. Your points stay with you.
        </DialogDescription>
        {open ? <LinkBody redirectTo={redirectTo()} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LinkBody({ redirectTo }: { redirectTo: string }) {
  const signIn = useSignIn({ redirectTo });
  return (
    <LinkCtaView
      {...signIn}
      headingLevel={3}
      note="Redeeming points needs a linked account."
      className="border-0 shadow-none"
    />
  );
}
