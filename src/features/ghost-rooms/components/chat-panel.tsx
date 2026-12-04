"use client";

import { CHAT_MAX_CHARS, CHAT_MIN_INTERVAL_MS } from "@repo/shared/contract";
import { useEffect, useRef, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Input } from "~/shared/components/ui/input";
import { cn } from "~/shared/lib/utils";
import { clampHandle } from "../lib/handle";
import type { ChatLine } from "../realtime/room-state";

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
  const logRef = useRef<HTMLDivElement>(null);
  const lastId = lines.at(-1)?.id;

  // Scroll only the log, never the page, so joining a room keeps the page at the top.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when a new line lands
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [lastId]);

  useEffect(() => {
    if (!cooling) return;
    const id = setTimeout(() => setCooling(false), CHAT_MIN_INTERVAL_MS);
    return () => clearTimeout(id);
  }, [cooling]);

  return (
    <StickerCard
      role="region"
      aria-label="Room chat"
      className={cn("min-h-0 gap-2 px-3.5 py-3.5", className)}
    >
      <h3 className="m-0 font-heading text-2xl leading-tight">Room chat</h3>
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        className="max-h-40 min-h-16 flex-1 overflow-y-auto text-sm min-[1180px]:max-h-none"
      >
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {lines.length === 0 ? <li className="text-muted-foreground">No messages yet.</li> : null}
          {lines.map((line) => (
            <li key={line.id} className="wrap-break-word">
              <b className={line.from === selfId ? "text-brand-purple-ink" : "text-foreground"}>
                {clampHandle(line.handle)}:
              </b>{" "}
              {line.text}
            </li>
          ))}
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
          maxLength={CHAT_MAX_CHARS}
          aria-label="Chat message"
          placeholder="Say something"
          autoComplete="off"
          enterKeyHint="send"
          className="h-11 min-w-0 flex-1 rounded-[10px_6px_10px_6px] border-[2.5px] border-border bg-card text-base"
        />
        <CrayonButton
          type="submit"
          tone="daily"
          disabled={cooling || !text.trim()}
          className="min-h-11 text-xl"
        >
          Send
        </CrayonButton>
      </form>
    </StickerCard>
  );
}
