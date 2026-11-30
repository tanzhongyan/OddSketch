"use client";

import { useMemo, useState } from "react";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { createFixtureRunPort } from "../run/fixture-port";
import type { RunToday } from "../run/model";
import { browserStore } from "../run/pending-queue";
import { CREDIT_LINE } from "../themes";
import { DailyRound } from "./daily-round";
import { DailySummary } from "./daily-summary";
import { RecognizerBridge } from "./recognizer-bridge";
import { useDailyRound } from "./use-daily-round";

/** The Doodle Requests board. */
export const DRAW_HREF = "/board";

/** The starter tool. The equipped tool replaces it once the cosmetics read exists. */
const STARTER_TOOL = {
  id: "wobble-spade",
  name: "Wobble Spade",
  breakQuirk: "the blade chips into three crumbs",
};

/**
 * The /daily screen: the seven-round run, then the end-of-day summary. The server page passes
 * today's rounds; the port is the only link to a backend.
 */
export function DailyPage({ initialToday }: { initialToday: RunToday }) {
  const [port] = useState(() => createFixtureRunPort({ store: browserStore() }));
  const view = useDailyRound({ today: initialToday, port, syncOnMount: true });
  const nextPromptAt = useMemo(() => new Date(initialToday.nextPromptAt), [initialToday]);
  const summaryPhase = view.phase === "summary";

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
      <ModeHeader
        mode="daily"
        title="Daily Dig"
        line={`Day ${initialToday.dayNumber}: seven rounds, 20 seconds each.`}
        backHref="/"
        backLabel="Home"
      />
      <div className="px-3 min-[700px]:px-6">
        {summaryPhase ? (
          <DailySummary
            summary={view.summary.data}
            status={view.summary.status}
            nextPromptAt={nextPromptAt}
            onRetry={view.refetchToday}
            onPractise={view.practise}
            drawHref={DRAW_HREF}
          />
        ) : (
          <DailyRound view={view} today={initialToday} tool={STARTER_TOOL} />
        )}
      </div>
      {view.recognizerNeeded ? <RecognizerBridge key={view.recognizerAttempt} view={view} /> : null}
      <p className="m-0 px-3 text-sm text-muted-foreground min-[700px]:px-6">{CREDIT_LINE}</p>
    </main>
  );
}
