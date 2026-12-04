import type { Meta, StoryObj } from "@storybook/react";
import { useRef, useState } from "react";
import { Button } from "~/shared/components/ui/button";
import { ConfettiBurst } from "./confetti-burst";

/** A depth number with the burst thrown from it. Replay remounts the burst, so it plays again. */
function ConfettiFromNumber({ seed, count, big }: { seed: string; count: number; big: boolean }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [run, setRun] = useState(0);
  return (
    <div className="grid min-h-[60vh] place-items-center gap-4 p-6">
      <span ref={anchor} className="font-semibold text-5xl tabular-nums">
        1,240 m
      </span>
      <Button type="button" onClick={() => setRun((r) => r + 1)}>
        Replay
      </Button>
      <ConfettiBurst key={run} seed={seed} count={count} play big={big} anchor={anchor} />
    </div>
  );
}

const meta: Meta<typeof ConfettiFromNumber> = {
  title: "Daily dig/ConfettiBurst",
  component: ConfettiFromNumber,
  args: { seed: "2026-12-10", count: 85, big: false },
  parameters: { layout: "fullscreen" },
};

export default meta;
type Story = StoryObj<typeof ConfettiFromNumber>;

export const NormalDay: Story = {};

export const BigDay: Story = {
  args: { count: 160, big: true },
};
