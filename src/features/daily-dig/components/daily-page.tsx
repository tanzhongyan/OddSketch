"use client";

import { CREDIT_LINE } from "@repo/shared/contract";
import { type ReactNode, useMemo, useRef, useSyncExternalStore } from "react";
import { DepthHintList, PeekPanel, PowerUpButton } from "~/features/power-ups";
import { AdSlot } from "~/shared/components/ad-slot";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { RedeemDialog } from "~/shared/components/crayon/redeem-dialog";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { useTRPCClient } from "~/trpc/react";
import { createFixtureRunPort } from "../run/fixture-port";
import type { RunToday } from "../run/model";
import { browserStore } from "../run/pending-queue";
import { createTrpcRunPort } from "../run/trpc-port";
import { DailyRound } from "./daily-round";
import { DailySummary } from "./daily-summary";
import { NextDigCountdown } from "./next-dig-countdown";
import { RecognizerBridge } from "./recognizer-bridge";
import { useDailyPowerUp, useDailyRound } from "./use-daily-round";
import { useDesktopBoard } from "./use-desktop-board";
import { useEquippedTool } from "./use-equipped-tool";

/** The Doodle Requests board. */
const DRAW_HREF = "/board";

const subscribeNoop = () => () => {};
const getHydrated = () => true;
const getNotHydrated = () => false;

/**
 * The /daily screen: the seven-round run, then the end-of-day summary. The server page passes
 * the day's themes; the port reads the player's stored rounds once after mount.
 */
export function DailyPage({
  initialToday,
  supportHref = null,
  bottomSlot,
}: {
  initialToday: RunToday;
  /** `/sponsor` while sponsor_page is on, else null. */
  supportHref?: string | null;
  /** Below the whole board at every width, never between the canvas and the submit button. */
  bottomSlot?: ReactNode;
}) {
  const hydrated = useSyncExternalStore(subscribeNoop, getHydrated, getNotHydrated);
  const desktop = useDesktopBoard();
  const client = useTRPCClient();
  const port = useMemo(
    () =>
      FIXTURE_PORTS ? createFixtureRunPort({ store: browserStore() }) : createTrpcRunPort(client),
    [client],
  );
  const view = useDailyRound({ today: initialToday, port, syncOnMount: true });
  const powerUp = useDailyPowerUp(view, initialToday.date);
  const tool = useEquippedTool();
  const powerUpButtonRef = useRef<HTMLButtonElement>(null);
  const nextPromptAt = useMemo(() => new Date(initialToday.nextPromptAt), [initialToday]);
  const summaryPhase = view.phase === "summary";

  const powerUpPanel =
    powerUp.activePanel === "peek" && powerUp.peekClass ? (
      <PeekPanel
        className={powerUp.peekClass}
        status={powerUp.peekStatus}
        file={powerUp.peekFile}
        onRetry={powerUp.retryPeek}
        onClose={powerUp.closePanel}
      />
    ) : powerUp.activePanel === "hint" ? (
      <DepthHintList rows={powerUp.hintList} onClose={powerUp.closePanel} />
    ) : null;

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-2.5 pb-10">
      <ModeHeader
        mode="daily"
        title="Daily Dig"
        line={
          <>
            <b className="text-foreground">Solo</b>
            <span className="max-[699px]:hidden">
              {" "}
              · same 7 themes for everyone · new dig in{" "}
              <NextDigCountdown nextPromptAt={nextPromptAt} />
            </span>
          </>
        }
        backHref="/"
        backLabel="All modes"
      />
      <div className="px-2.5 min-[700px]:px-6">
        {summaryPhase ? (
          <DailySummary
            summary={view.summary.data}
            status={view.summary.status}
            nextPromptAt={nextPromptAt}
            onRetry={view.refetchToday}
            onPractise={view.practise}
            drawHref={DRAW_HREF}
            supportHref={supportHref}
          />
        ) : (
          <DailyRound
            view={view}
            today={initialToday}
            tool={tool}
            supportHref={supportHref}
            powerUpSlot={
              <PowerUpButton
                offers={powerUp.offers}
                used={powerUp.used}
                isLinked={powerUp.isLinked}
                usesLeftToday={powerUp.usesLeftToday}
                loading={powerUp.loading}
                disabled={view.phase !== "drawing"}
                onPick={powerUp.pick}
                buttonRef={powerUpButtonRef}
              />
            }
            powerUpPanel={powerUpPanel}
            powerUpStatus={powerUp.statusMessage}
            powerUpDialog={<RedeemDialog {...powerUp.dialogProps} finalFocus={powerUpButtonRef} />}
          />
        )}
      </div>
      {bottomSlot ? (
        <div className="px-2.5 min-[700px]:px-6">{bottomSlot}</div>
      ) : !summaryPhase && !desktop ? (
        // From 1180px the board's right column holds this slot.
        <div className="px-2.5 min-[700px]:px-6 min-[1180px]:hidden">
          <AdSlot
            slot="daily-bottom"
            drawing={null}
            loading={!hydrated}
            supportHref={supportHref}
          />
        </div>
      ) : null}
      {view.recognizerNeeded ? <RecognizerBridge key={view.recognizerAttempt} view={view} /> : null}
      <p className="m-0 px-3 text-sm text-muted-foreground min-[700px]:px-6">{CREDIT_LINE}</p>
    </main>
  );
}
