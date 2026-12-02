import { type PowerUpOffer, themeById } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useDrawingCanvas } from "~/features/canvas-engine";
import {
  DepthHintList,
  hintRows,
  type PeekFile,
  PeekPanel,
  PowerUpButton,
} from "~/features/power-ups";
import { RedeemDialog } from "~/shared/components/crayon/redeem-dialog";
import { ROUND_MS } from "../round";
import type { RunSnapshot } from "../run/engine";
import { sampleDistribution, sampleResult, sampleToday } from "../run/fixtures";
import type { Tier } from "../run/model";
import { DailyRound, type DailyRoundScreenView } from "./daily-round";

const today = sampleToday();
const tool = {
  id: "wobble-spade",
  name: "Wobble Spade",
  breakQuirk: "the blade chips into three crumbs",
};
const SAMPLE_OFFERS: PowerUpOffer[] = [
  {
    id: "peek",
    name: "Peek",
    effect: "See how real people drew the deepest answer.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 150,
    held: 0,
    freeToday: 0,
  },
  {
    id: "hint",
    name: "Depth hint",
    effect: "See how deep every answer in this theme digs.",
    modes: ["ranked", "practice", "room"],
    pricePoints: 100,
    held: 0,
    freeToday: 0,
  },
];
const SAMPLE_PEEK: PeekFile = {
  class: "owl",
  doodles: Array.from({ length: 6 }, (_, i) => ({
    key: `story-${i + 1}`,
    strokes: [
      [
        [60, 128, 196, 128, 60],
        [60, 40, 60, 210, 60],
      ],
    ],
  })),
};

function resultsFor(tiers: (Tier | null)[]) {
  let total = 0;
  return tiers.map((tier, i) => {
    const r = sampleResult(i + 1, tier, {}, total);
    total = r.totalMetres;
    return r;
  });
}

type Props = { phase: RunSnapshot["phase"]; round?: number } & Partial<DailyRoundScreenView> & {
    challenge?: boolean;
    powerUpMode?: "ready" | "paused" | "used" | "guest" | "noneLeft" | "peek" | "hint";
  };

function Harness({
  phase,
  round = 1,
  challenge = false,
  powerUpMode = "ready",
  ...overrides
}: Props) {
  const controller = useDrawingCanvas({ disabled: phase !== "drawing" });
  const results =
    overrides.results ??
    resultsFor(["crumb", "pebble", null].slice(0, round - 1) as (Tier | null)[]);
  const theme = today.themes[round - 1] ?? null;
  const fullTheme = theme ? themeById(theme.themeId) : undefined;
  const view: DailyRoundScreenView = {
    phase,
    round,
    practice: false,
    theme,
    results,
    lastResult: results.at(-1) ?? null,
    previousTotal: 0,
    countdownStep: null,
    secondsLeft: ROUND_MS / 1000,
    roundMs: ROUND_MS,
    guess: null,
    canSubmit: false,
    message: null,
    startPressed: false,
    powerUp:
      powerUpMode === "used" || powerUpMode === "peek"
        ? "peek"
        : powerUpMode === "hint"
          ? "hint"
          : null,
    distribution: { status: "success", data: sampleDistribution() },
    summary: { status: "pending", data: undefined },
    controller,
    start: () => {},
    submit: () => {},
    digDone: () => {},
    retryDistribution: () => {},
    next: () => {},
    retryModel: () => {},
    practise: () => {},
    exitPractice: () => {},
    refetchToday: () => {},
    powerUpCallbacks: { onOpen: () => {}, onCancel: () => {}, onApplied: () => {} },
    ...overrides,
  };

  const powerUpSlot = (
    <PowerUpButton
      offers={SAMPLE_OFFERS}
      used={view.powerUp !== null}
      isLinked={powerUpMode !== "guest"}
      usesLeftToday={powerUpMode === "noneLeft" ? 0 : 3}
      disabled={phase !== "drawing"}
      onPick={() => {}}
    />
  );

  const powerUpPanel =
    powerUpMode === "peek" ? (
      <PeekPanel className="owl" status="ready" file={SAMPLE_PEEK} onClose={() => {}} />
    ) : powerUpMode === "hint" && fullTheme ? (
      <DepthHintList rows={hintRows(fullTheme.classes)} onClose={() => {}} />
    ) : null;

  const powerUpDialog =
    powerUpMode === "paused" ? (
      <RedeemDialog
        open
        reward="Peek"
        detail="See how real people drew the deepest answer."
        cost={{ kind: "points", price: 150 }}
        balance={400}
        status="idle"
        onRedeem={() => {}}
        onCancel={() => {}}
      />
    ) : null;

  return (
    <DailyRound
      view={view}
      today={{ ...today, challenge }}
      tool={tool}
      powerUpSlot={powerUpSlot}
      powerUpPanel={powerUpPanel}
      powerUpStatus={
        powerUpMode === "peek"
          ? "Redeemed Peek"
          : powerUpMode === "hint"
            ? "Redeemed Depth hint"
            : null
      }
      powerUpDialog={powerUpDialog}
    />
  );
}

const meta: Meta<typeof Harness> = {
  title: "Daily dig/DailyRound",
  component: Harness,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof Harness>;

export const Loading: Story = { args: { phase: "loading" } };
export const LoadingStartPressed: Story = { args: { phase: "loading", startPressed: true } };
export const Ready: Story = { args: { phase: "ready" } };
export const ReadyRound4: Story = { args: { phase: "ready", round: 4 } };
export const Challenge: Story = { args: { phase: "ready", challenge: true } };
export const Countdown: Story = { args: { phase: "countdown", countdownStep: 2 } };
/** Draw with the pointer: the fake recogniser answers once the canvas has ink. */
export const Drawing: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000 - 6,
    guess: { label: "cow", confidence: 0.62 },
    canSubmit: true,
  },
};
export const DrawingOffPrompt: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000 - 24,
    guess: { label: "airplane", confidence: 0.4 },
    canSubmit: true,
  },
};
/** A power-up dialog is open: the clock is frozen and the submit is disabled. */
export const Paused: Story = {
  args: { phase: "paused", secondsLeft: ROUND_MS / 1000 - 12, powerUpMode: "paused" },
};
export const Used: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000,
    guess: { label: "cow", confidence: 0.62 },
    canSubmit: true,
    powerUpMode: "used",
  },
};
export const Guest: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000 - 5,
    powerUpMode: "guest",
  },
};
export const NoneLeftToday: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000 - 5,
    powerUpMode: "noneLeft",
  },
};
export const PeekOpen: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000 - 2,
    powerUpMode: "peek",
  },
};
export const HintOpen: Story = {
  args: {
    phase: "drawing",
    secondsLeft: ROUND_MS / 1000 - 2,
    powerUpMode: "hint",
  },
};

export const Submitting: Story = {
  args: { phase: "submitting", secondsLeft: ROUND_MS / 1000 - 11 },
};
export const Dig: Story = {
  args: {
    phase: "dig",
    round: 3,
    results: resultsFor(["crumb", "pebble", "crystal"]),
    previousTotal: 12,
  },
};
export const Others: Story = {
  args: { phase: "others", round: 3, results: resultsFor(["crumb", "pebble", "crystal"]) },
};
export const PracticeDone: Story = { args: { phase: "practice-done", practice: true } };
export const Offline: Story = { args: { phase: "offline" } };
export const ModelError: Story = { args: { phase: "model-error" } };
export const Rejected: Story = {
  args: {
    phase: "rejected",
    message: "That dig could not be saved. Go back to today and play the next round.",
  },
};
