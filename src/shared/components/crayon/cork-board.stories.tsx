import type { Meta, StoryObj } from "@storybook/react";
import { CorkBoard } from "./cork-board";
import { StickerCard } from "./sticker-card";

const meta: Meta<typeof CorkBoard> = {
  title: "Crayon/CorkBoard",
  component: CorkBoard,
  parameters: { layout: "padded" },
};
export default meta;
type Story = StoryObj<typeof CorkBoard>;

export const Titled: Story = {
  args: {
    title: "Pinned on the wall",
    className: "max-w-2xl",
    children: (
      <div className="grid gap-3 min-[700px]:grid-cols-2">
        <StickerCard className="gap-1 py-3">
          <p className="m-0 font-bold">Mossy Ghost</p>
          <p className="m-0 text-sm text-muted-foreground">Requested by Grave Grounds Coffee</p>
        </StickerCard>
        <StickerCard className="gap-1 py-3">
          <p className="m-0 font-bold">Sleepy Pumpkin</p>
          <p className="m-0 text-sm text-muted-foreground">Requested by Bonebreak Bikes</p>
        </StickerCard>
      </div>
    ),
  },
};

export const NoticeStyle: Story = {
  args: {
    className: "max-w-[520px]",
    panelClassName:
      "grid grid-cols-[minmax(0,1fr)_112px] gap-2 p-2 min-[700px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] min-[700px]:gap-3 min-[700px]:p-3",
    children: (
      <>
        <StickerCard className="-rotate-1 gap-1.5 px-3 pt-3 pb-2.5">
          <span className="text-[13px] text-muted-foreground">
            Requested by Grave Grounds Coffee
          </span>
          <p className="m-0 text-base leading-[1.3] font-bold">
            Draw a ghost enjoying a very large cup of cocoa.
          </p>
          <span className="text-[13px] text-muted-foreground">Ends in 18h</span>
        </StickerCard>
        <StickerCard variant="dashed" className="rotate-2 items-center justify-center p-2 text-xs">
          Pinned photo
        </StickerCard>
      </>
    ),
  },
};

export const Empty: Story = {
  args: {
    title: "Pinned on the wall",
    className: "max-w-xl",
    children: (
      <StickerCard variant="dashed" className="py-4">
        <p className="m-0">New Requests get pinned here once voting closes.</p>
      </StickerCard>
    ),
  },
};
