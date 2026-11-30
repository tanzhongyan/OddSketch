"use client";

import { DrawingCanvas, ToolDock } from "~/features/canvas-engine";
import { RecognitionControls } from "~/features/doodle-recognition";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { TimerBar } from "~/shared/components/crayon/timer-bar";
import { cn } from "~/shared/lib/utils";
import { ROUND_MS } from "../round";
import { ROUNDS_PER_RUN, type RunToday } from "../run/model";
import { DigScene, type DigTool } from "./dig-scene";
import { OthersDrew } from "./others-drew";
import { tierDot } from "./tier-badge";
import type { DailyRoundView } from "./use-daily-round";

export type DailyRoundScreenView = Omit<
  DailyRoundView,
  "engine" | "recognizerNeeded" | "recognizerAttempt"
>;

export interface DailyRoundProps {
  view: DailyRoundScreenView;
  today: Pick<RunToday, "date" | "themes" | "challenge">;
  tool: DigTool;
  className?: string;
}

/** What a screen reader hears: each countdown step, 10 and 5 seconds left, and the end. */
export function liveMessage(
  view: Pick<DailyRoundScreenView, "phase" | "countdownStep" | "secondsLeft">,
): string {
  if (view.phase === "countdown" && view.countdownStep !== null) return String(view.countdownStep);
  if (view.phase === "drawing" && (view.secondsLeft === 10 || view.secondsLeft === 5)) {
    return `${view.secondsLeft} seconds left`;
  }
  if (view.phase === "submitting") return "Time is up";
  return "";
}

function RoundDots({ view }: { view: Pick<DailyRoundScreenView, "results"> }) {
  return (
    <ol className="m-0 flex list-none gap-1.5 p-0" aria-label="Rounds dug so far">
      {Array.from({ length: ROUNDS_PER_RUN }, (_, i) => {
        const result = view.results[i];
        return (
          <li
            key={result?.round ?? `open-${i + 1}`}
            className={cn(
              "flex size-5 items-center justify-center rounded-full border-2 border-border text-xs",
              result?.tier ? tierDot[result.tier] : result ? "bg-muted" : "bg-card",
            )}
          >
            <span className="sr-only">
              {result ? (result.tier ?? "nothing dug up") : "not played"}
            </span>
            {result && result.tier === null ? "✕" : null}
          </li>
        );
      })}
    </ol>
  );
}

function Notice({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <StickerCard variant="panel" role="alert" className="max-w-md gap-3 py-4">
      <h2 className="m-0 font-heading text-2xl">{title}</h2>
      {children ? <p className="m-0">{children}</p> : null}
      {action}
    </StickerCard>
  );
}

/** The daily round screen, one view per phase of the run. */
export function DailyRound({ view, today, tool, className }: DailyRoundProps) {
  const { phase, round, theme, practice } = view;
  const last = view.lastResult;
  const roundLabel = practice ? "Practice round" : `Round ${round} of ${ROUNDS_PER_RUN}`;
  const classes = theme?.classes ?? [];
  const playing = phase === "drawing" || phase === "submitting";

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <span role="status" aria-live="polite" className="sr-only">
        {liveMessage(view)}
      </span>

      {phase === "loading" || phase === "ready" || phase === "countdown" ? (
        <StickerCard className="max-w-xl gap-3 py-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="m-0 font-heading text-3xl">{roundLabel}</h2>
            {today.challenge ? <LabelTag tilt="right">Challenge day</LabelTag> : null}
          </div>
          <p className="m-0 text-xl text-balance">{theme?.prompt}</p>
          {practice ? null : <RoundDots view={view} />}

          {phase === "countdown" ? (
            <p
              aria-hidden="true"
              className="m-0 text-center font-heading text-9xl leading-none text-brand-purple-ink"
            >
              {view.countdownStep}
            </p>
          ) : (
            <>
              {phase === "loading" ? (
                <div
                  role="progressbar"
                  aria-label="Waking the Ghost"
                  aria-busy="true"
                  className="h-4 w-full animate-pulse rounded-full border-3 border-border bg-secondary"
                />
              ) : null}
              <CrayonButton
                tone="daily"
                size="lg"
                className="self-start"
                onClick={view.start}
                disabled={view.startPressed}
              >
                {view.startPressed ? "Starting..." : "Dig"}
              </CrayonButton>
            </>
          )}
        </StickerCard>
      ) : null}

      {playing ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="m-0 font-heading text-2xl">{roundLabel}</h2>
            <p className="m-0 text-lg text-balance">{theme?.prompt}</p>
          </div>
          <TimerBar secondsLeft={view.secondsLeft} totalSeconds={ROUND_MS / 1000} />
          <div className="flex flex-col gap-3 min-[700px]:flex-row min-[700px]:items-start">
            <DrawingCanvas controller={view.controller} className="min-w-0 flex-1" />
            <div className="min-[700px]:hidden">
              <ToolDock controller={view.controller} orientation="row" />
            </div>
            <div className="hidden min-[700px]:block">
              <ToolDock controller={view.controller} orientation="column" />
            </div>
          </div>
          {phase === "submitting" ? (
            <p role="status" className="m-0 font-heading text-2xl">
              Burying your dig...
            </p>
          ) : (
            <RecognitionControls
              guess={view.guess}
              canvasEmpty={view.guess === null}
              status="ready"
              verb="Bury it"
              offPrompt={view.guess !== null && !classes.includes(view.guess.label)}
              onSubmit={() => view.submit()}
            />
          )}
        </>
      ) : null}

      {phase === "dig" && last ? (
        <DigScene
          key={last.round}
          result={last}
          previousTotal={view.previousTotal}
          drawing={view.controller.strokes.length > 0 ? view.controller.strokes : null}
          tool={tool}
          seed={today.date}
          onDone={view.digDone}
          className="max-w-xl"
        />
      ) : null}

      {phase === "others" && last ? (
        <OthersDrew
          distribution={view.distribution.data}
          status={view.distribution.status}
          prompt={today.themes[last.round - 1]?.prompt ?? ""}
          yourLabel={last.label}
          onRetry={view.retryDistribution}
          onNext={view.next}
          nextLabel={last.round >= ROUNDS_PER_RUN ? "See your dig" : "Next round"}
          className="max-w-md"
        />
      ) : null}

      {phase === "practice-done" ? (
        <Notice
          title="Practice round done"
          action={
            <div className="flex flex-wrap gap-3">
              <CrayonButton tone="daily" onClick={view.next}>
                Practise again
              </CrayonButton>
              <CrayonButton tone="primary" onClick={view.exitPractice}>
                Back to your dig
              </CrayonButton>
            </div>
          }
        >
          Nothing was saved, so your ranked run is unchanged.
        </Notice>
      ) : null}

      {phase === "offline" ? (
        <Notice title="No signal">
          Your dig is saved and will be sent when you are back online.
        </Notice>
      ) : null}

      {phase === "model-error" ? (
        <Notice
          title="The Ghost could not wake up"
          action={
            <CrayonButton tone="daily" onClick={view.retryModel} className="self-start">
              Try again
            </CrayonButton>
          }
        >
          This round is unused. Try again when you are ready.
        </Notice>
      ) : null}

      {phase === "rejected" ? (
        <Notice
          title="That dig was not saved"
          action={
            <CrayonButton tone="daily" onClick={view.refetchToday} className="self-start">
              Back to today
            </CrayonButton>
          }
        >
          {view.message}
        </Notice>
      ) : null}
    </div>
  );
}
