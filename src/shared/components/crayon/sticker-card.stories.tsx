import type { Meta, StoryObj } from "@storybook/react";
import { CardContent, CardTitle } from "~/shared/components/ui/card";
import { StickerCard } from "./sticker-card";

const meta: Meta<typeof StickerCard> = {
  title: "Crayon/StickerCard",
  component: StickerCard,
};

export default meta;
type Story = StoryObj<typeof StickerCard>;

const body = (title: string, line: string) => (
  <CardContent className="flex flex-col gap-2 px-0">
    <CardTitle className="text-2xl">{title}</CardTitle>
    <p>{line}</p>
  </CardContent>
);

export const Sticker: Story = {
  args: {
    variant: "sticker",
    className: "max-w-sm",
    children: body("Today's dig", "Seven rounds, twenty seconds each."),
  },
};

export const Panel: Story = {
  args: {
    variant: "panel",
    className: "max-w-sm",
    children: body("Last 7 digs", "Your deepest run so far was 212 m."),
  },
};

export const Dashed: Story = {
  args: {
    variant: "dashed",
    className: "max-w-sm",
    children: body("Keep OddSketch free", "Supporters get an exclusive cosmetic."),
  },
};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-6">
      <StickerCard className="w-64">{body("Sticker", "The default card.")}</StickerCard>
      <StickerCard variant="panel" className="w-64">
        {body("Panel", "The alternate fill.")}
      </StickerCard>
      <StickerCard variant="dashed" className="w-64">
        {body("Dashed", "House cards and notes.")}
      </StickerCard>
    </div>
  ),
};
