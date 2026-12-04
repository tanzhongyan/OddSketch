"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { DrawingCanvas, ToolDock } from "~/features/canvas-engine";
import { RecognitionControls } from "~/features/doodle-recognition";
import { AdSlot } from "~/shared/components/ad-slot";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { LabelTag } from "~/shared/components/crayon/label-tag";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { guessText } from "~/shared/components/crayon/submit-state";
import { TimerBar } from "~/shared/components/crayon/timer-bar";
import { useDockHidden } from "~/shared/hooks/use-floating-dock";
import { cn } from "~/shared/lib/utils";
import { ROUND_MS } from "../round";
import { ROUNDS_PER_RUN, type RunResult, type RunTheme, type RunToday } from "../run/model";
import { moveStyleOf } from "./dig-fx";
import { DigScene, type DigTool } from "./dig-scene";
import { DigToolSprite } from "./dig-tool";
import { OthersDrew } from "./others-drew";
import { DepthStrip, ShaftColumn, ShaftView } from "./shaft-column";
import { SoundToggle } from "./sound-toggle";
import { ThingsThatCount } from "./things-that-count";
import { tierDot } from "./tier-badge";
import type { DailyRoundView } from "./use-daily-round";
import { useDesktopBoard } from "./use-desktop-board";
import { useOwnedPens } from "./use-owned-pens";

/** A new round starts at the top of the page, not where the last round was scrolled to. */
function useTopOnNewRound(round: number) {
  const seen = useRef(round);
  useEffect(() => {
    if (round === seen.current) return;
    seen.current = round;
    window.scrollTo({ top: 0 });
  }, [round]);
}

const PHONE_QUERY = "(max-width: 699px)";

/** On a phone, the round column scrolls to the top of the screen when the round starts. */
function useRoundInView(fit: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (fit && window.matchMedia(PHONE_QUERY).matches)
      ref.current?.scrollIntoView({ block: "start" });
  }, [fit]);
  return ref;
}

/**
 * While a round runs on a phone, the column fills the screen above the 68 px tab bar and the
 * canvas takes the height left over, up to its 4:3 size at full width.
 */
const PHONE_FIT_COLUMN =
  "max-[699px]:min-h-[calc(100dvh-68px-1rem-env(safe-area-inset-top))] max-[699px]:scroll-mt-[calc(0.5rem+env(safe-area-inset-top))] max-[699px]:gap-1.5 max-[699px]:[container-type:inline-size]";
const PHONE_FIT_CANVAS =
  "max-[699px]:aspect-auto max-[699px]:min-h-[131px] max-[699px]:max-h-[calc((100cqw-11px)*0.75+11px)] max-[699px]:flex-[1_1_0px] max-[699px]:[contain:size]";

export type DailyRoundScreenView = Omit<
  DailyRoundView,
  "engine" | "recognizerNeeded" | "recognizerAttempt"
>;

export interface DailyRoundProps {
  view: DailyRoundScreenView;
  today: Pick<RunToday, "date" | "themes" | "challenge">;
  tool: DigTool;
  /** The power-up button, drawn at the end of the colour row in the ToolDock while drawing or paused. */
  powerUpSlot?: ReactNode;
  /** Active PeekPanel or DepthHintList, placed beside the canvas on wide screens and above it on phones. */
  powerUpPanel?: ReactNode;
  /** Confirmation line after a power-up redeems, e.g. "Redeemed Peek". */
  powerUpStatus?: string | null;
  /** Shared RedeemDialog rendered over the round while picking a power-up. */
  powerUpDialog?: ReactNode;
  /** `/sponsor` while sponsor_page is on, else null. */
  supportHref?: string | null;
  className?: string;
}

/** Shaft column keeps its drawing-phase width during the dig, so it never outgrows the drawing column. */
export const ROUND_GRID_COLUMNS =
  "min-[700px]:grid-cols-[300px_minmax(0,1fr)] min-[1180px]:grid-cols-[340px_minmax(0,1fr)_300px]";

/**
 * The row under the canvas: the guess and the submit button. It has no fixed height: the guess
 * space is reserved by `reserveGuess`, and the status lines around it keep their own reserved
 * lines. The power-up button sits in the colour row of the ToolDock, not here.
 */
export const CONTROLS_ROW_CLASS =
  "flex min-h-15 flex-wrap items-center justify-center gap-x-3.5 gap-y-2.5 max-[699px]:min-h-12 min-[700px]:min-h-[118px]";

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

/** The seven round pips: dug rounds take their tier colour, the current one is ringed. */
function RoundDots({
  results,
  current,
}: {
  results: readonly RunResult[];
  current: number | null;
}) {
  return (
    <ol className="m-0 flex list-none items-center gap-1.5 p-0" aria-label="Rounds dug so far">
      {Array.from({ length: ROUNDS_PER_RUN }, (_, i) => {
        const result = results[i];
        const now = current === i + 1 && !result;
        return (
          <li
            key={result?.round ?? `open-${i + 1}`}
            aria-current={now ? "step" : undefined}
            className={cn(
              "flex size-[22px] items-center justify-center rounded-full border-[2.5px] border-border text-xs leading-none font-bold",
              result?.tier
                ? tierDot[result.tier]
                : result
                  ? "bg-secondary text-destructive"
                  : "bg-card",
              now &&
                "bg-mode-daily text-mode-daily-ink outline-3 outline-offset-2 outline-brand-purple-ink outline-solid",
            )}
          >
            <span className="sr-only">
              {result ? (result.tier ?? "nothing dug up") : now ? "this round" : "not played"}
            </span>
            {result && result.tier === null ? <span aria-hidden="true">✕</span> : null}
            {now ? <span aria-hidden="true">{i + 1}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

/** The round header sticker: round count, pips, the prompt with a highlighter and the clock. */
function RoundBar({
  label,
  prompt,
  results,
  current,
  timer,
  challenge,
  compact,
}: {
  label: string;
  prompt: string | undefined;
  results: readonly RunResult[] | null;
  current: number | null;
  timer: ReactNode;
  challenge: boolean;
  /** While drawing on a phone: the pips give way so the canvas and the button fit. */
  compact: boolean;
}) {
  return (
    <StickerCard
      className={cn(
        "flex-row flex-wrap items-center gap-x-3.5 gap-y-2 px-3 py-2 min-[700px]:px-4 min-[700px]:py-2.5",
        compact && "max-[699px]:gap-y-1 max-[699px]:py-1.5",
      )}
    >
      <h2 className="m-0 font-heading text-[26px] leading-none min-[700px]:text-3xl">{label}</h2>
      {results ? (
        <div className={cn(compact && "max-[699px]:hidden")}>
          <RoundDots results={results} current={current} />
        </div>
      ) : null}
      {challenge ? <LabelTag tilt="right">Challenge day</LabelTag> : null}
      {prompt ? (
        <p className="order-3 m-0 min-w-0 basis-full font-heading text-[26px] leading-[1.05] text-balance min-[1180px]:order-none min-[1180px]:flex-[1_1_200px] min-[1180px]:basis-auto min-[1180px]:text-3xl">
          <span className="underline decoration-mode-daily decoration-[6px] underline-offset-[3px] [text-decoration-skip-ink:none]">
            {prompt}
          </span>
        </p>
      ) : null}
      {timer ? <div className="ml-auto min-[1180px]:ml-0">{timer}</div> : null}
    </StickerCard>
  );
}

/** "Today's dig": the seven prompts, what was dug for each and the metres it added. */
function TodayList({
  themes,
  results,
  current,
}: {
  themes: readonly RunTheme[];
  results: readonly RunResult[];
  current: number | null;
}) {
  return (
    <StickerCard className="shrink-0 gap-0 px-4 py-3.5" role="region" aria-label="Today's dig">
      <h3 className="m-0 font-heading text-2xl leading-tight">Today&apos;s dig</h3>
      <p className="m-0 mb-2 text-sm text-muted-foreground">
        Seven rounds, {ROUND_MS / 1000} s each.
      </p>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {themes.map((theme) => {
          const result = results[theme.round - 1];
          const now = current === theme.round && !result;
          return (
            <li
              key={theme.round}
              aria-current={now ? "step" : undefined}
              className={cn("flex min-h-[34px] items-center gap-2.5 text-sm", now && "font-bold")}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "inline-flex size-[22px] flex-none items-center justify-center rounded-full border-[2.5px] border-border text-xs font-bold",
                  result?.tier ? tierDot[result.tier] : "bg-card",
                )}
              >
                {theme.round}
              </span>
              <span className="min-w-0 flex-1">
                {result
                  ? result.label
                    ? guessText(result.label)
                    : "nothing dug up"
                  : theme.prompt}
              </span>
              {result ? (
                <span className="ml-auto font-pixel text-base tabular-nums">
                  +{result.metres} m
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </StickerCard>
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
    <StickerCard variant="panel" role="alert" className="gap-3 py-4">
      <h2 className="m-0 font-heading text-2xl">{title}</h2>
      {children ? <p className="m-0">{children}</p> : null}
      {action}
    </StickerCard>
  );
}

/**
 * The daily board, one view per phase of the run: the shaft on the left, the round header and
 * the stage in the middle, and today's prompts with the billboard on the right.
 */
export function DailyRound({
  view,
  today,
  tool,
  powerUpSlot,
  powerUpPanel,
  powerUpStatus,
  powerUpDialog,
  supportHref = null,
  className,
}: DailyRoundProps) {
  const isDesktop = useDesktopBoard();
  const { phase, round, theme, practice } = view;
  const owned = useOwnedPens();
  const last = view.lastResult;
  const roundLabel = practice ? "Practice round" : `Round ${round} of ${ROUNDS_PER_RUN}`;
  const classes = theme?.classes ?? [];
  const playing = phase === "drawing" || phase === "paused" || phase === "submitting";
  const hintsShown =
    theme !== null &&
    (playing || phase === "loading" || phase === "ready" || phase === "countdown");
  const guessLabel = phase === "drawing" ? (view.guess?.label ?? null) : null;
  useDockHidden(playing);
  useTopOnNewRound(round);
  const fit = playing || phase === "countdown";
  const columnRef = useRoundInView(fit);
  const digging = phase === "dig" && last !== null;
  const shownRound = digging || phase === "others" ? (last?.round ?? round) : round;
  const shownLabel = practice ? roundLabel : `Round ${shownRound} of ${ROUNDS_PER_RUN}`;
  const shownPrompt =
    digging || phase === "others" ? today.themes[shownRound - 1]?.prompt : theme?.prompt;
  const total = view.results.at(-1)?.totalMetres ?? 0;
  const current = practice || digging || phase === "others" ? null : round;

  const roundBar = (
    <RoundBar
      label={shownLabel}
      prompt={shownPrompt}
      results={practice ? null : view.results}
      current={current}
      challenge={today.challenge && (phase === "ready" || phase === "loading")}
      compact={playing}
      timer={
        playing ? (
          <TimerBar
            secondsLeft={view.secondsLeft}
            totalSeconds={Math.max(1, Math.ceil(view.roundMs / 1000))}
            variant="clock"
          />
        ) : null
      }
    />
  );

  const side = (
    <aside className="hidden min-h-0 min-w-0 flex-col gap-3.5 overflow-y-auto min-[1180px]:flex">
      <TodayList themes={today.themes} results={view.results} current={current} />
      {hintsShown ? (
        <ThingsThatCount classes={classes} guessLabel={guessLabel} collapsible={false} />
      ) : null}
      {isDesktop ? (
        <>
          <AdSlot slot="daily-side" drawing={null} supportHref={supportHref} className="shrink-0" />
          <AdSlot
            slot="daily-bottom"
            drawing={null}
            supportHref={supportHref}
            className="shrink-0"
          />
        </>
      ) : null}
    </aside>
  );

  const grid = (shaft: ReactNode, centre: ReactNode) => (
    <div
      className={cn(
        "flex flex-col gap-3 min-[700px]:grid min-[700px]:min-h-[max(620px,calc(100dvh-152px))] min-[1180px]:h-[calc(100dvh-152px)] min-[700px]:items-stretch min-[700px]:gap-5",
        ROUND_GRID_COLUMNS,
        className,
      )}
    >
      <span role="status" aria-live="polite" className="sr-only">
        {liveMessage(view)}
      </span>
      {shaft}
      <div
        ref={columnRef}
        className={cn("flex min-h-0 min-w-0 flex-col gap-3.5", fit && PHONE_FIT_COLUMN)}
      >
        {digging || playing ? null : <DepthStrip metres={total} className="min-[700px]:hidden" />}
        {roundBar}
        {hintsShown ? (
          <>
            <ThingsThatCount
              classes={classes}
              guessLabel={guessLabel}
              collapsible
              defaultOpen
              className="min-[700px]:hidden"
            />
            <ThingsThatCount
              classes={classes}
              guessLabel={guessLabel}
              collapsible={false}
              className="hidden min-[700px]:flex min-[1180px]:hidden"
            />
          </>
        ) : null}
        {centre}
      </div>
      {side}
    </div>
  );

  const shaftColumn = (body: ReactNode, phoneHidden: boolean, metres = total) => (
    <ShaftColumn
      metres={metres}
      headerSlot={<SoundToggle />}
      className={cn(
        "h-[min(58vh,460px)] min-[700px]:h-auto",
        phoneHidden && "hidden min-[700px]:flex",
      )}
    >
      {body}
    </ShaftColumn>
  );

  if (digging && last) {
    return (
      <DigScene
        key={last.round}
        result={last}
        previousTotal={view.previousTotal}
        drawing={view.controller.strokes.length > 0 ? view.controller.strokes : null}
        tool={tool}
        seed={today.date}
        onDone={view.digDone}
        layout={({ shaft, panel, metres }) =>
          grid(
            shaftColumn(shaft, false, metres),
            <StickerCard className="min-h-0 flex-1 justify-center">{panel}</StickerCard>,
          )
        }
      />
    );
  }

  const staticShaft = shaftColumn(
    <ShaftView
      metres={total}
      seed={today.date}
      tool={<DigToolSprite tool={tool} style={moveStyleOf(tool.id)} />}
    />,
    true,
  );

  return grid(
    staticShaft,
    <>
      {phase === "loading" || phase === "ready" || phase === "countdown" ? (
        <StickerCard className="flex-1 items-center justify-center gap-4 py-6 text-center min-[700px]:min-h-[360px]">
          {phase === "countdown" ? (
            <p
              aria-hidden="true"
              className="m-0 font-heading text-9xl leading-none text-brand-purple-ink"
            >
              {view.countdownStep}
            </p>
          ) : (
            <>
              <p className="m-0 max-w-md text-lg text-pretty">
                Draw the prompt in {ROUND_MS / 1000} seconds. The Ghost names it, and rarer answers
                dig deeper.
              </p>
              {phase === "loading" ? (
                <div
                  role="progressbar"
                  aria-label="Waking the Ghost"
                  aria-busy="true"
                  className="h-4 w-full max-w-xs animate-pulse rounded-full border-3 border-border bg-secondary"
                />
              ) : null}
              <CrayonButton
                tone="daily"
                size="lg"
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
          <div className="flex min-h-0 flex-col gap-3 max-[699px]:contents min-[700px]:flex-1 min-[700px]:flex-row min-[700px]:items-stretch">
            {powerUpPanel ? (
              <div className="shrink-0 min-[700px]:order-2 min-[700px]:w-72 min-[700px]:overflow-y-auto min-[700px]:pb-1.5">
                {powerUpPanel}
              </div>
            ) : null}
            <DrawingCanvas
              controller={view.controller}
              className={cn(
                "min-w-0 min-[700px]:order-1 min-[700px]:aspect-auto min-[700px]:min-h-[191px] min-[700px]:min-w-[251px] min-[700px]:flex-1",
                PHONE_FIT_CANVAS,
              )}
            />
          </div>
          {phase === "submitting" ? (
            <p role="status" className="m-0 min-h-15 text-center font-heading text-2xl">
              Burying your dig...
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {phase === "paused" ? (
                <p role="status" className="m-0 text-center font-heading text-2xl">
                  Paused. The clock waits while you pick.
                </p>
              ) : null}
              <div className={CONTROLS_ROW_CLASS}>
                <RecognitionControls
                  guess={phase === "paused" ? null : view.guess}
                  canvasEmpty={phase === "paused" || view.guess === null}
                  status="ready"
                  verb="Bury it"
                  offPrompt={view.guess !== null && !classes.includes(view.guess.label)}
                  reserveGuess
                  compactOnPhone
                  onSubmit={() => view.submit()}
                />
                {powerUpStatus ? (
                  <p
                    role="status"
                    aria-live="polite"
                    className="m-0 rounded-lg border-2 border-border bg-secondary px-3 py-1 text-center text-sm font-bold text-brand-purple-ink"
                  >
                    {powerUpStatus}
                  </p>
                ) : null}
              </div>
            </div>
          )}
          <ToolDock
            controller={view.controller}
            pens={owned.pens}
            selectedPen={owned.selectedPen}
            onPickPen={owned.pickPen}
            powerUps={powerUpSlot}
          />
          {powerUpDialog}
        </>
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
    </>,
  );
}
