import type { Meta, StoryObj } from "@storybook/react";
import { SAMPLE_DATE, sampleRun } from "../run/fixtures";
import type { Tier } from "../run/model";
import { DailySummary } from "./daily-summary";

const meta: Meta<typeof DailySummary> = {
  title: "Daily dig/DailySummary",
  component: DailySummary,
  args: {
    status: "success",
    nextPromptAt: new Date(`${SAMPLE_DATE}T23:59:00Z`),
    drawHref: "/board",
    onRetry: () => {},
    onPractise: () => {},
  },
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof DailySummary>;

const run = (tiers: (Tier | null)[]): Story => ({ args: { summary: sampleRun(tiers).summary } });

export const SunnyLawn = run(Array(7).fill(null));
export const RootTangle = run(["crumb", "pebble", null, "nugget", "crumb", "pebble", "crumb"]);
export const BoneAttic = run(["nugget", "crystal", "relic", "pebble", "crumb", "nugget", null]);
export const GoldVein = run(["relic", "relic", "crystal", "crystal", "relic", "nugget", "pebble"]);
export const CandyCore = run(Array(7).fill("moonstone"));
export const OneFailRound = run(["crystal", "relic", null, "crystal", "nugget", "pebble", "crumb"]);

const helped = sampleRun([
  "nugget",
  "crystal",
  "relic",
  "pebble",
  "crumb",
  "nugget",
  "pebble",
]).summary;

/** A peek in round 2: "Dug with help" by the total and the percentile, the icon on round 2. */
export const Assisted: Story = {
  args: {
    summary: {
      ...helped,
      assisted: true,
      rounds: helped.rounds.map((r) => (r.round === 2 ? { ...r, powerUp: "peek" } : r)),
    },
  },
};
export const Unassisted: Story = { args: { summary: helped } };

export const BeatPercentHidden: Story = {
  args: {
    summary: {
      ...sampleRun(["crumb", null, null, null, null, null, null]).summary,
      beatPercent: null,
    },
  },
};

export const DrawingsCleared: Story = {
  args: {
    summary: (() => {
      const { summary } = sampleRun([
        "nugget",
        "crystal",
        "relic",
        "pebble",
        "crumb",
        "nugget",
        "crumb",
      ]);
      return { ...summary, rounds: summary.rounds.map((r) => ({ ...r, drawing: null })) };
    })(),
  },
};

export const Loading: Story = { args: { status: "pending", summary: undefined } };
export const LoadFailed: Story = { args: { status: "error", summary: undefined } };
export const Practice: Story = { args: { ...BoneAttic.args, practice: true } };
export const ReducedMotion: Story = { args: { ...GoldVein.args, reduceMotion: true } };
