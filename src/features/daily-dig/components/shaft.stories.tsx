import type { Meta, StoryObj } from "@storybook/react";
import { makeFakeDrawing, StaticCanvas } from "~/features/canvas-engine";
import { SAMPLE_DATE } from "../run/fixtures";
import { SHAFT_FLOOR_METRES } from "./motion";
import { Shaft } from "./shaft";
import { ShaftView } from "./shaft-column";

const meta: Meta<typeof Shaft> = {
  title: "Daily dig/Shaft",
  component: Shaft,
  args: { seed: SAMPLE_DATE, showScale: true },
};

export default meta;
type Story = StoryObj<typeof Shaft>;

const at = (totalMetres: number): Story => ({ args: { totalMetres } });

export const SunnyLawnTop = at(0);
export const SunnyLawnBottom = at(9);
export const WormySoilTop = at(10);
export const WormySoilBottom = at(39);
export const RootTangleTop = at(40);
export const RootTangleBottom = at(79);
export const JunkDrawerTop = at(80);
export const JunkDrawerBottom = at(129);
export const ClayCellarTop = at(130);
export const ClayCellarBottom = at(189);
export const BoneAtticTop = at(190);
export const BoneAtticBottom = at(249);
export const GemPocketTop = at(250);
export const GemPocketBottom = at(309);
export const GoldVeinTop = at(310);
export const GoldVeinBottom = at(399);
export const CandyCoreTop = at(400);
export const CandyCoreDeep = at(490);

/** The scrolling view draws the whole world down to the heart rock floor. */
const floor = (totalMetres: number): Story => ({
  args: { totalMetres, floorMetres: SHAFT_FLOOR_METRES },
});
export const FloorAt280 = floor(280);
export const FloorAt400 = floor(400);
export const FloorAt450 = floor(450);
export const FloorAt490 = floor(490);

/** A view taller than the world at 0 m: ground and heart rock fill it to the bottom. */
export const TallViewAtZero: Story = {
  render: () => (
    <div className="flex h-[1400px] w-[300px]">
      <ShaftView metres={0} seed={SAMPLE_DATE} />
    </div>
  ),
};

const depths = [4, 12, 40, 68, 120, 190, 240];

export const WithMarkers: Story = {
  args: {
    totalMetres: 240,
    markers: depths.map((metres, i) => ({
      metres,
      node: (
        <div className="w-14 rotate-2 border-3 border-border bg-card">
          <StaticCanvas strokes={makeFakeDrawing(i + 1)} />
        </div>
      ),
    })),
  },
};

export const Animated: Story = { args: { totalMetres: 120, animate: true } };
