"use client";

import {
  LinkCta,
  type LinkProviderName,
  type LinkResult,
} from "~/shared/components/crayon/link-cta";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";

/** The "Save your bones" modal a guest sees on Buy. */
export function LinkDialog({
  open,
  onClose,
  link,
  onLinked,
}: {
  open: boolean;
  onClose: () => void;
  link: (provider: LinkProviderName) => Promise<LinkResult>;
  onLinked: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent showCloseButton className="border-3 border-border">
        <DialogTitle className="sr-only">Link an account to buy</DialogTitle>
        <DialogDescription className="sr-only">
          Buying needs a linked account. Your points stay with you.
        </DialogDescription>
        <LinkCta
          link={link}
          onLinked={onLinked}
          headingLevel={3}
          note="Cosmetics are bought with a linked account."
          className="border-0 shadow-none"
        />
      </DialogContent>
    </Dialog>
  );
}
