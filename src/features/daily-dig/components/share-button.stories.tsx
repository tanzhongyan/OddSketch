import type { Decorator, Meta, StoryObj } from "@storybook/react";
import { useEffect, useRef } from "react";
import { sampleRun } from "../run/fixtures";
import { ShareButton } from "./share-button";
import { buildCard, paintShareCard } from "./share-card";

const { summary } = sampleRun(["crumb", "pebble", null, "crystal", "nugget", "relic", "pebble"]);
const allFail = sampleRun(Array(7).fill(null)).summary;

const meta: Meta<typeof ShareButton> = {
  title: "Daily dig/ShareButton",
  component: ShareButton,
  args: { summary },
};

export default meta;
type Story = StoryObj<typeof ShareButton>;

export const Default: Story = {};

const blockClipboard: Decorator = (Story) => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: () => Promise.reject(new Error("blocked")) },
  });
  return <Story />;
};

/** Copy fails: the text shows in a selectable box and no toast appears. */
export const ClipboardBlocked: Story = { decorators: [blockClipboard] };

/** Seven black squares and 0 m. */
export const AllFail: Story = { args: { summary: allFail } };

function CardPreview({ accountName }: { accountName?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const dark = document.documentElement.classList.contains("dark");
    paintShareCard(
      buildCard(summary, { variant: dark ? "dark" : "light", accountName }),
      ref.current,
    );
  }, [accountName]);
  return <canvas ref={ref} className="h-auto w-full max-w-sm border-3 border-border" />;
}

/** Switch the toolbar theme to see both variants; no label, theme or prompt is painted. */
export const CardLight: Story = { render: () => <CardPreview /> };
export const CardDark: Story = { render: () => <CardPreview />, globals: { theme: "dark" } };
export const CardWithAccountName: Story = { render: () => <CardPreview accountName="Kim" /> };
