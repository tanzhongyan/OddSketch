import type { Meta, StoryObj } from "@storybook/react";
import { useRef, useState } from "react";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { Button } from "~/shared/components/ui/button";
import { DrawingViewer, type ViewerRound } from "./drawing-viewer";

/** Test fixture: seven rounds with fake drawings, two misses, one best find. */
const rounds: ViewerRound[] = [
  {
    round: 1,
    depthMetres: 12,
    drawing: makeFakeDrawing(11),
    frame: null,
    pen: null,
    label: "hot_dog",
    tier: "crumb",
    best: false,
  },
  {
    round: 2,
    depthMetres: 19,
    drawing: makeFakeDrawing(12),
    frame: "washi-tape",
    pen: "crumbs",
    label: "cat",
    tier: "pebble",
    best: false,
  },
  {
    round: 3,
    depthMetres: 19,
    drawing: null,
    frame: null,
    pen: null,
    label: null,
    tier: null,
    best: false,
  },
  {
    round: 4,
    depthMetres: 44,
    drawing: makeFakeDrawing(14),
    frame: "crust-frame",
    pen: "rainbow-smear",
    label: "lighthouse",
    tier: "nugget",
    best: false,
  },
  {
    round: 5,
    depthMetres: 61,
    drawing: makeFakeDrawing(15),
    frame: "sticker-sheet",
    pen: "plain-crayon",
    label: "moon",
    tier: "relic",
    best: true,
  },
  {
    round: 6,
    depthMetres: 70,
    drawing: null,
    frame: null,
    pen: null,
    label: null,
    tier: null,
    best: false,
  },
  {
    round: 7,
    depthMetres: 82,
    drawing: makeFakeDrawing(17),
    frame: "doodle-box",
    pen: "wobble-worm",
    label: "sea_turtle",
    tier: "crystal",
    best: false,
  },
];

/** Test fixture: a trigger button that opens round 2, and focus goes back to it on close. */
function OpenFromTrigger() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  return (
    <>
      <Button ref={trigger} variant="outline" className="min-h-11" onClick={() => setIndex(1)}>
        Open round 2
      </Button>
      <DrawingViewer
        rounds={rounds}
        index={index}
        onIndexChange={setIndex}
        onClose={() => setIndex(null)}
        finalFocus={trigger}
      />
    </>
  );
}

function Viewer({ start }: { start: number | null }) {
  const [index, setIndex] = useState<number | null>(start);
  return (
    <DrawingViewer
      rounds={rounds}
      index={index}
      onIndexChange={setIndex}
      onClose={() => setIndex(null)}
    />
  );
}

const meta = {
  title: "Daily dig/DrawingViewer",
  component: Viewer,
  args: { start: 0 },
} satisfies Meta<typeof Viewer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Test fixture: opens on a drawing with a guess and a tier. */
export const OpenOnDrawing: Story = { args: { start: 1 } };

/** Test fixture: a round with no drawing, shown as Nothing dug up. */
export const NothingDugUp: Story = { args: { start: 2 } };

/** Test fixture: the best find, with the crown. */
export const BestFind: Story = { args: { start: 4 } };

/** Test fixture: the first round, where the previous button is disabled. */
export const FirstRound: Story = { args: { start: 0 } };

/** Test fixture: the last round, where the next button is disabled. */
export const LastRound: Story = { args: { start: 6 } };

/** Test fixture: focus returns to the trigger after the viewer closes. */
export const FocusReturn: Story = { render: () => <OpenFromTrigger /> };
