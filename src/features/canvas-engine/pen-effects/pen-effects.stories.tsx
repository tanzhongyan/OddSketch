import type { Meta, StoryObj } from "@storybook/react";
import { ReplayCanvas } from "../components/replay-canvas";
import { StaticCanvas } from "../components/static-canvas";
import { makeFakeDrawing } from "../testing/fake-drawing";

const meta: Meta<typeof StaticCanvas> = {
  title: "Canvas engine/Pen effects",
  component: StaticCanvas,
  parameters: { layout: "padded" },
};

export default meta;
type Story = StoryObj<typeof StaticCanvas>;

const EFFECT_PENS = [
  "crumbs",
  "rainbow-smear",
  "wobble-worm",
  "hourglass-pencil",
  "confetti-pop",
  "comet-crayon",
  "glow-snail",
  "moonbeam-chalk",
  "gold-leaf-crayon",
  "bat-trail",
  "plain-crayon",
];

/**
 * Every pen drawn over the same generated test-fixture strokes (not a player's drawing).
 * Plain Crayon is last and has no effect.
 */
/** A replay frame with a pen: the final frame of a test-fixture drawing, with its pen effect. */
export const ReplayWithPen: StoryObj<typeof ReplayCanvas> = {
  render: () => (
    <div className="max-w-sm">
      <ReplayCanvas strokes={makeFakeDrawing(7)} playing={false} pen="rainbow-smear" />
    </div>
  ),
};

export const AllPens: Story = {
  render: () => {
    const strokes = makeFakeDrawing(7);
    return (
      <div className="grid grid-cols-1 gap-4 min-[700px]:grid-cols-2">
        {EFFECT_PENS.map((pen) => (
          <figure key={pen} className="m-0 flex flex-col gap-1">
            <figcaption className="text-sm font-bold">{pen} (test fixture)</figcaption>
            <StaticCanvas strokes={strokes} pen={pen} />
          </figure>
        ))}
      </div>
    );
  },
};
