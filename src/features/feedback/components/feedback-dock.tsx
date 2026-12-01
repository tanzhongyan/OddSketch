"use client";

import { MessageSquarePlus } from "lucide-react";
import type * as React from "react";
import { focusOutline } from "~/shared/components/crayon/focus";
import { Button } from "~/shared/components/ui/button";
import { useDockState } from "~/shared/hooks/use-floating-dock";
import { cn } from "~/shared/lib/utils";
import { FeedbackDialog } from "./feedback-dialog";

/** The trigger look: a round sticker under 1180 px, a pill with its label from 1180 px. */
export const dockButtonClassName = cn(
  "inline-flex size-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border-3 border-border bg-card text-base text-card-foreground hover:bg-card shadow-[3px_4px_0_var(--color-shadow)] transition-[translate,box-shadow] duration-100",
  "hover:-translate-y-0.5 hover:shadow-[4px_6px_0_var(--color-shadow)] motion-reduce:transition-none motion-reduce:hover:translate-none",
  "min-[1180px]:w-auto min-[1180px]:rounded-[20px_8px_18px_10px/10px_18px_8px_20px] min-[1180px]:px-3.5 min-[1180px]:font-bold",
  focusOutline,
);

/** The floating feedback button at the bottom right of every page. */
export function FeedbackDock() {
  const { hidden, raise } = useDockState();
  return (
    <div
      style={{ "--dock-raise": `${raise}px` } as React.CSSProperties}
      className={cn(
        "fixed right-4 bottom-[calc(80px+env(safe-area-inset-bottom)+var(--dock-raise))] z-40 print:hidden min-[700px]:bottom-[calc(16px+var(--dock-raise))]",
        hidden && "hidden",
      )}
    >
      <FeedbackDialog
        trigger={
          <Button aria-label="Send feedback" className={dockButtonClassName}>
            <MessageSquarePlus aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.4} />
            <span className="hidden min-[1180px]:inline">Feedback</span>
          </Button>
        }
      />
    </div>
  );
}
