"use client";

import { Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { useShareSheet } from "~/shared/components/share";
import { Input } from "~/shared/components/ui/input";
import { cn } from "~/shared/lib/utils";
import { invitePayload } from "../lib/share";

export interface InviteLinkProps {
  url: string;
  code: string;
  className?: string;
}

/** The room's invite link with a copy button that confirms in text, and the share sheet. */
export function InviteLink({ url, code, className }: InviteLinkProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const share = useShareSheet(useMemo(() => invitePayload(code), [code]));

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
      <CrayonButton tone="secondary" onClick={share.open}>
        <Share2 aria-hidden="true" />
        Share invite
      </CrayonButton>
      {share.sheet}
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
