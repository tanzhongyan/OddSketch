import type { Meta, StoryObj } from "@storybook/react";
import { CATALOGUE_SEED } from "../catalogue";
import { FramedDrawing } from "./framed-drawing";

const frames = CATALOGUE_SEED.filter((c) => c.kind === "frame").map((c) => c.id);

/** Test fixture: a plain box stands in for a drawing. */
const Sample = ({ label }: { label: string }) => (
  <div className="flex aspect-[4/3] w-full items-center justify-center bg-card text-xs font-bold">
    {label}
  </div>
);

const meta: Meta<typeof FramedDrawing> = {
  title: "Cosmetics/FramedDrawing",
  component: FramedDrawing,
  args: { frame: "washi-tape", children: <Sample label="Sample drawing" /> },
};
export default meta;
type Story = StoryObj<typeof FramedDrawing>;

export const Starter: Story = { args: { frame: "doodle-box" } };
export const Unknown: Story = { args: { frame: "not-a-frame" } };

/** Every frame in the catalogue, side by side, each around the same fixture. */
export const AllFrames: Story = {
  render: () => (
    <div className="grid w-[min(100%,640px)] grid-cols-2 gap-6 min-[700px]:grid-cols-3">
      {frames.map((id) => (
        <figure key={id} className="m-0 flex flex-col gap-2">
          <FramedDrawing frame={id}>
            <Sample label={id} />
          </FramedDrawing>
        </figure>
      ))}
    </div>
  ),
};
