"use client";

import { track } from "@repo/shared/analytics";
import { useMutation } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "~/features/auth";
import { Chip } from "~/shared/components/crayon/chip";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Label } from "~/shared/components/ui/label";
import { Textarea } from "~/shared/components/ui/textarea";
import { usePrefersReducedMotion } from "~/shared/hooks/use-reduced-motion";
import { cn } from "~/shared/lib/utils";
import { useTRPC } from "~/trpc/react";
import { askDue, ratingAskKey, utcDay } from "../ask-rules";

export type RatingActivity = "daily" | "room" | "vote";
export type RatingScore = 1 | 2 | 3;

export const RATING_ANNOUNCEMENT = "A short rating card is at the end of this page";

const THANKS_HOLD_MS = 4_000;
const THANKS_FADE_MS = 150;

const CHOICES: ReadonlyArray<{ score: RatingScore; label: string }> = [
  { score: 1, label: "Meh" },
  { score: 2, label: "Fine" },
  { score: 3, label: "Loved it" },
];

function RatingFace({ score }: { score: RatingScore }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="9" cy="10" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="10" r="0.9" fill="currentColor" stroke="none" />
      {score === 1 ? <path d="M8.5 16c1.1-1.3 2.3-1.8 3.5-1.8s2.4.5 3.5 1.8" /> : null}
      {score === 2 ? <path d="M9 15.2h6" /> : null}
      {score === 3 ? <path d="M8.2 14.3c1 1.9 2.3 2.7 3.8 2.7s2.8-.8 3.8-2.7" /> : null}
    </svg>
  );
}

export interface RatingAskViewProps {
  score: RatingScore | null;
  note: string;
  phase: "open" | "thanks" | "fading";
  pending?: boolean;
  error?: boolean;
  announcement?: string;
  onSelectScore: (score: RatingScore) => void;
  onNoteChange: (note: string) => void;
  onSend: () => void;
  onDismiss: () => void;
  className?: string;
}

/** Presentational inline rating card shown at the end of a session. */
export function RatingAskView({
  score,
  note,
  phase,
  pending = false,
  error = false,
  announcement = "",
  onSelectScore,
  onNoteChange,
  onSend,
  onDismiss,
  className,
}: RatingAskViewProps) {
  const noteId = useId();
  const errorId = useId();

  if (phase === "thanks" || phase === "fading") {
    return (
      <div
        className={cn(
          "w-full max-w-[420px] transition-opacity duration-150 motion-reduce:transition-none",
          phase === "fading" ? "opacity-0" : "opacity-100",
          className,
        )}
      >
        <StickerCard variant="dashed" role="status" className="gap-1 py-4">
          <p className="m-0 font-heading text-[26px] leading-tight text-card-foreground">
            Thanks. That helps.
          </p>
        </StickerCard>
      </div>
    );
  }

  return (
    <div className={cn("w-full max-w-[420px]", className)}>
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
      <StickerCard variant="dashed" className="gap-3 py-4 text-left">
        <h2 className="m-0 font-heading text-[26px] leading-tight font-normal text-card-foreground">
          How was that?
        </h2>
        <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
          <legend className="sr-only">Session rating</legend>
          {CHOICES.map((choice) => (
            <Chip
              key={choice.score}
              type="button"
              selected={score === choice.score}
              disabled={pending}
              onSelectedChange={() => onSelectScore(choice.score)}
            >
              <RatingFace score={choice.score} />
              <span>{choice.label}</span>
            </Chip>
          ))}
        </fieldset>
        {score !== null ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={noteId} className="font-bold">
              Tell us more (optional)
            </Label>
            <Textarea
              id={noteId}
              rows={2}
              maxLength={2000}
              value={note}
              disabled={pending}
              onChange={(event) => onNoteChange(event.target.value)}
              aria-invalid={error}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
        ) : null}
        {error ? (
          <p id={errorId} role="alert" className="m-0 text-sm font-bold text-error">
            Could not send. Try again.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <CrayonButton
            type="button"
            tone="primary"
            disabled={score === null || pending}
            onClick={onSend}
          >
            {pending ? "Sending..." : "Send"}
          </CrayonButton>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onDismiss}
            className={cn("min-h-11 px-3 text-base font-bold", focusOutline)}
          >
            Not now
          </Button>
        </div>
      </StickerCard>
    </div>
  );
}

async function resolveRatingUserId(): Promise<string> {
  try {
    const client = getSupabaseBrowserClient();
    const { data } = await client.auth.getSession();
    return data.session?.user?.id ?? "guest";
  } catch {
    return "guest";
  }
}

function readLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocalStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in private or restricted browsing modes.
  }
}

/**
 * Inline session-end rating card. Shown at most once per player per UTC day on this device.
 */
export function RatingAsk({
  activity,
  className,
}: {
  activity: RatingActivity;
  className?: string;
}) {
  const pathname = usePathname() ?? "/";
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<"checking" | "hidden" | "open" | "thanks" | "fading" | "done">(
    "checking",
  );
  const [score, setScore] = useState<RatingScore | null>(null);
  const [note, setNote] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const claimedRef = useRef(false);
  const storageKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void resolveRatingUserId().then((userId) => {
      if (cancelled) return;
      const key = ratingAskKey(userId);
      storageKeyRef.current = key;
      const now = new Date();
      if (claimedRef.current) {
        setPhase((current) => (current === "checking" ? "open" : current));
        return;
      }
      if (!askDue(readLocalStorage(key), now)) {
        setPhase("hidden");
        return;
      }
      claimedRef.current = true;
      writeLocalStorage(key, utcDay(now));
      setPhase("open");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase !== "open") return;
    const timer = window.setTimeout(() => {
      setAnnouncement(RATING_ANNOUNCEMENT);
    }, 50);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "thanks") return;
    const holdTimer = window.setTimeout(() => {
      if (reducedMotion) {
        setPhase("done");
      } else {
        setPhase("fading");
      }
    }, THANKS_HOLD_MS);
    return () => window.clearTimeout(holdTimer);
  }, [phase, reducedMotion]);

  useEffect(() => {
    if (phase !== "fading") return;
    const fadeTimer = window.setTimeout(() => {
      setPhase("done");
    }, THANKS_FADE_MS);
    return () => window.clearTimeout(fadeTimer);
  }, [phase]);

  const trpc = useTRPC();
  const submit = useMutation(
    trpc.feedback.submit.mutationOptions({
      onSuccess: () => {
        void track({ event: "feedback_submitted", properties: { kind: "rating", activity } });
        setPhase("thanks");
      },
    }),
  );

  if (phase === "checking" || phase === "hidden" || phase === "done") {
    return null;
  }

  return (
    <RatingAskView
      score={score}
      note={note}
      phase={phase}
      pending={submit.isPending}
      error={submit.isError}
      announcement={announcement}
      onSelectScore={(nextScore) => {
        setScore(nextScore);
        if (submit.isError) submit.reset();
      }}
      onNoteChange={setNote}
      onSend={() => {
        if (score === null || submit.isPending) return;
        submit.mutate({
          kind: "rating",
          score,
          body: note.trim(),
          page: pathname,
        });
      }}
      onDismiss={() => {
        if (storageKeyRef.current) {
          writeLocalStorage(storageKeyRef.current, utcDay(new Date()));
        }
        setPhase("done");
      }}
      className={className}
    />
  );
}
