import type { Meta, StoryObj } from "@storybook/react";
import { useDrawingCanvas } from "~/features/canvas-engine";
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
  };

function Harness({ phase, round = 1, challenge = false, ...overrides }: Props) {
  const controller = useDrawingCanvas({ disabled: phase !== "drawing" });
  const results =
    overrides.results ??
    resultsFor(["crumb", "pebble", null].slice(0, round - 1) as (Tier | null)[]);
  const view: DailyRoundScreenView = {
    phase,
    round,
    practice: false,
    theme: today.themes[round - 1] ?? null,
    results,
    lastResult: results.at(-1) ?? null,
    previousTotal: 0,
    countdownStep: null,
    secondsLeft: ROUND_MS / 1000,
    guess: null,
    canSubmit: false,
    message: null,
    startPressed: false,
    powerUp: null,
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
  return <DailyRound view={view} today={{ ...today, challenge }} tool={tool} />;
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
/** A power-up dialog is open: the clock is frozen and the submit is gone. */
export const Paused: Story = {
  args: { phase: "paused", secondsLeft: ROUND_MS / 1000 - 12 },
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
