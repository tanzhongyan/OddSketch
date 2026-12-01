"use client";

import { roomCodeSchema } from "@repo/shared/contract";
import { useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { cn } from "~/shared/lib/utils";

export interface JoinByCodeProps {
  onJoin: (code: string) => void;
  className?: string;
}

/** Four letters in, a room code out. The Join button waits for four letters. */
export function JoinByCode({ onJoin, className }: JoinByCodeProps) {
  const [value, setValue] = useState("");
  const parsed = roomCodeSchema.safeParse(value);
  return (
    <form
      className={cn("flex flex-wrap items-end gap-2", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success) onJoin(parsed.data);
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="join-code">Room code</Label>
        <Input
          id="join-code"
          value={value}
          onChange={(event) =>
            setValue(
              event.target.value
                .replace(/[^a-z]/gi, "")
                .toUpperCase()
                .slice(0, 4),
            )
          }
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={4}
          placeholder="ABCD"
          className="h-11 w-32 text-center font-heading text-2xl tracking-widest"
        />
      </div>
      <CrayonButton type="submit" tone="multiplayer" disabled={!parsed.success}>
        Join
      </CrayonButton>
    </form>
  );
}
