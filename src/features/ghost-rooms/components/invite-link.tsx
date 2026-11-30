"use client";

import { useEffect, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { Input } from "~/shared/components/ui/input";
import { cn } from "~/shared/lib/utils";

export interface InviteLinkProps {
  url: string;
  className?: string;
}

/** The room's invite link with a copy button that confirms in text. */
export function InviteLink({ url, className }: InviteLinkProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const id = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(id);
  }, [state]);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Input
        readOnly
        value={url}
        aria-label="Invite link"
        onFocus={(event) => event.currentTarget.select()}
        className="h-11 min-w-0 flex-1 basis-56 text-base"
      />
      <CrayonButton
        tone="multiplayer"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        Copy invite link
      </CrayonButton>
      <span role="status" className="text-sm text-muted-foreground">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy failed. Select the link instead."
            : ""}
      </span>
    </div>
  );
}
