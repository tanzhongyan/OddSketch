import type { Meta, StoryObj } from "@storybook/react";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { SAMPLE_DATE, sampleResult } from "../run/fixtures";
import { DigScene } from "./dig-scene";

const spade = {
  id: "wobble-spade",
  name: "Wobble Spade",
  breakQuirk: "the blade chips into three crumbs",
};

const meta: Meta<typeof DigScene> = {
  title: "Daily dig/DigScene",
  component: DigScene,
  args: {
    drawing: makeFakeDrawing(3),
    tool: spade,
    seed: SAMPLE_DATE,
    previousTotal: 0,
    onDone: () => {},
    className: "max-w-xl",
  },
  // A new key restarts the scene when the story is reloaded.
  render: (args) => <DigScene key={JSON.stringify(args.result)} {...args} />,
};

export default meta;
type Story = StoryObj<typeof DigScene>;

export const Crumb: Story = { args: { result: sampleResult(1, "crumb") } };
export const Pebble: Story = { args: { result: sampleResult(1, "pebble") } };
export const Nugget: Story = { args: { result: sampleResult(1, "nugget") } };
export const Crystal: Story = { args: { result: sampleResult(1, "crystal") } };
export const Relic: Story = { args: { result: sampleResult(1, "relic") } };
export const MoonstoneFireworks: Story = { args: { result: sampleResult(1, "moonstone") } };

/** A Crystal from 20 m crosses the 40 m boundary into Root Tangle. */
export const LayerCrossing: Story = {
  args: { previousTotal: 20, result: sampleResult(2, "crystal", {}, 20) },
};

const core = { previousTotal: 360 };
export const CoreBreakWobbleSpade: Story = {
  args: { ...core, result: sampleResult(6, "relic", {}, 360) },
};
export const CoreBreakEspressoAuger: Story = {
  args: {
    ...core,
    result: sampleResult(6, "relic", {}, 360),
    tool: {
      id: "espresso-auger",
      name: "Espresso Auger",
      breakQuirk: "the bit spins off in a puff of steam",
    },
  },
};
export const CoreBreakSpokePick: Story = {
  args: {
    ...core,
    result: sampleResult(6, "relic", {}, 360),
    tool: {
      id: "spoke-pick",
      name: "Spoke Pick",
      breakQuirk: "the wheel pops off and wobbles away",
    },
  },
};
/** From 420 m toward the floor: the heart rock shows below the Candy Core. */
export const DeepCore: Story = {
  args: { previousTotal: 420, result: sampleResult(7, "moonstone", {}, 420) },
};

/** 399 m: still above the core, so the tool stays whole. */
export const NoBreakAt399: Story = {
  args: { previousTotal: 371, result: sampleResult(6, "crystal", {}, 371) },
};

export const FailTimeout: Story = {
  args: { result: sampleResult(2, null, {}, 12), previousTotal: 12 },
};
export const FailOffPrompt: Story = {
  args: { result: sampleResult(3, null, { label: null }, 40), previousTotal: 40 },
};

/** Tap the scene during the dig: it jumps to the end state. */
export const Skipped: Story = { args: { result: sampleResult(1, "relic") } };

export const ReducedMotion: Story = {
  args: { result: sampleResult(1, "crystal"), reduceMotion: true },
};

/** One story per move style (R5): pick arc, drill spin, hammer shakes and truck bounce. */
export const MovePick: Story = {
  args: {
    result: sampleResult(1, "nugget"),
    tool: { id: "pointy-pete", name: "Pointy Pete", breakQuirk: "Pete's face goes cross-eyed" },
  },
};
export const MoveDrill: Story = {
  args: {
    result: sampleResult(1, "nugget"),
    tool: {
      id: "twirly-drill",
      name: "Twirly Drill",
      breakQuirk: "the swirl unwinds like a ribbon",
    },
  },
};
export const MoveHammer: Story = {
  args: {
    result: sampleResult(1, "nugget"),
    tool: { id: "brrrt-hammer", name: "Brrrt Hammer", breakQuirk: "it brrrts itself to a stop" },
  },
};
export const MoveTruck: Story = {
  args: {
    result: sampleResult(1, "nugget"),
    tool: {
      id: "chonk-digger",
      name: "Chonk Digger",
      breakQuirk: "the wheel pops off and wobbles away",
    },
  },
};

/** A 320px phone: the tool, crumbs and "+N m" must stay inside the shaft with no sideways scroll. */
export const Phone320: Story = {
  args: { result: sampleResult(2, "pebble", {}, 20), previousTotal: 10 },
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
};
export const ReducedMotionFail: Story = {
  args: { result: sampleResult(1, null), reduceMotion: true },
};
