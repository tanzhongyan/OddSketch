"use client";

import { CHAT_MIN_INTERVAL_MS } from "@repo/shared/contract";
import { useEffect, useRef, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { Input } from "~/shared/components/ui/input";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import type { ChatLine } from "../realtime/room-state";
import { CHAT_MAX_LENGTH } from "../room-protocol";

export interface ChatPanelProps {
  lines: readonly ChatLine[];
  selfId: string | null;
  /** Returns false when the server-side interval has not passed, so the text stays in the box. */
  onSend: (text: string) => boolean;
  className?: string;
}

/** Room chat. Every string renders as React text. Send is disabled for one interval after a send. */
export function ChatPanel({ lines, selfId, onSend, className }: ChatPanelProps) {
  const [text, setText] = useState("");
  const [cooling, setCooling] = useState(false);
  const endRef = useRef<HTMLLIElement>(null);
  const lastId = lines.at(-1)?.id;

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when a new line lands
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [lastId]);

  useEffect(() => {
    if (!cooling) return;
    const id = setTimeout(() => setCooling(false), CHAT_MIN_INTERVAL_MS);
    return () => clearTimeout(id);
  }, [cooling]);

  return (
    <section aria-label="Chat" className={cn("flex min-h-0 flex-col gap-2", className)}>
      <div
        role="log"
        aria-live="polite"
        className="max-h-40 min-h-16 overflow-y-auto rounded-xl border-2 border-border bg-card p-2 text-sm"
      >
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {lines.length === 0 ? <li className="text-muted-foreground">No messages yet.</li> : null}
          {lines.map((line) => (
            <li key={line.id} className="wrap-break-word">
              <b className={line.from === selfId ? "text-brand-purple-ink" : undefined}>
                {clampHandle(line.handle)}:
              </b>{" "}
              {line.text}
            </li>
          ))}
          <li ref={endRef} aria-hidden="true" />
        </ul>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (cooling || !text.trim()) return;
          if (onSend(text)) {
            setText("");
            setCooling(true);
          }
        }}
      >
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={CHAT_MAX_LENGTH}
          aria-label="Chat message"
          placeholder="Say something"
          autoComplete="off"
          enterKeyHint="send"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <CrayonButton type="submit" tone="multiplayer" disabled={cooling || !text.trim()}>
          Send
        </CrayonButton>
      </form>
    </section>
  );
}
