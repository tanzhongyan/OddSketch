import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import type { PeekFile } from "../peek-file";
import { PeekPanel } from "./peek-panel";

const SAMPLE_FILE: PeekFile = {
  class: "airplane",
  doodles: [
    {
      key: "6566816799260672",
      strokes: [
        [
          [64, 45, 2, 0, 3, 69, 137, 172, 207, 253, 255, 236, 216, 63, 61, 62],
          [49, 50, 65, 67, 70, 85, 96, 96, 90, 73, 66, 53, 48, 49, 47, 43],
        ],
        [
          [114, 113, 118, 125, 143, 151, 158],
          [45, 38, 6, 0, 16, 46, 52],
        ],
        [
          [128, 123, 139, 159],
          [109, 123, 140, 103],
        ],
      ],
    },
    {
      key: "5284917015478272",
      strokes: [
        [
          [109, 142, 189, 180, 170, 145, 131],
          [38, 75, 109, 97, 74, 47, 38],
        ],
        [
          [124, 119, 124, 132, 140],
          [62, 66, 74, 77, 72],
        ],
        [
          [131, 187, 223, 232, 243, 254, 255, 241, 235, 227, 206, 186, 138, 85, 60, 14, 2, 2],
          [37, 47, 46, 42, 32, 12, 5, 0, 2, 15, 22, 21, 7, 4, 8, 4, 14, 24],
        ],
      ],
    },
    {
      key: "5217879387537408",
      strokes: [
        [
          [50, 63, 66, 72, 77, 76],
          [54, 0, 1, 11, 45, 53],
        ],
        [
          [46, 8, 0, 13, 49, 63, 72, 75, 132, 178, 214],
          [53, 66, 81, 94, 104, 154, 127, 102, 104, 99, 89],
        ],
        [
          [80, 169, 215, 236, 255, 220],
          [54, 60, 72, 70, 75, 84],
        ],
      ],
    },
    {
      key: "5835723640930304",
      strokes: [
        [
          [15, 14, 26, 54, 57, 57, 71, 231, 239, 242, 241, 236, 222, 197, 99, 42, 23, 13],
          [76, 69, 24, 26, 28, 57, 66, 87, 94, 102, 116, 123, 130, 130, 114, 100, 89, 77],
        ],
        [
          [36, 3, 0, 5, 14, 25, 49, 60],
          [80, 105, 111, 117, 124, 125, 112, 101],
        ],
        [
          [146, 203, 230, 249, 255],
          [76, 20, 0, 7, 24],
        ],
      ],
    },
    {
      key: "4534888906620928",
      strokes: [
        [
          [209, 98, 5, 0, 14, 51, 94, 146, 228, 254, 255, 251, 225, 149],
          [94, 94, 88, 100, 118, 138, 150, 151, 137, 125, 116, 111, 98, 85],
        ],
        [
          [121, 120, 129, 141, 149, 159, 159],
          [92, 66, 24, 2, 0, 21, 99],
        ],
        [
          [136, 130, 129, 134, 145, 155, 168, 172, 168],
          [153, 189, 226, 240, 241, 221, 167, 136, 121],
        ],
      ],
    },
    {
      key: "5939372757090304",
      strokes: [
        [
          [29, 83, 228, 245, 249, 255, 249, 187, 170, 15, 4, 1, 2, 48],
          [95, 88, 89, 92, 97, 121, 128, 131, 142, 138, 134, 129, 108, 89],
        ],
        [
          [68, 110, 129, 128, 125, 110, 109],
          [90, 33, 0, 44, 52, 72, 90],
        ],
        [
          [74, 81, 94, 97, 129, 138, 152, 156],
          [136, 188, 239, 240, 207, 194, 161, 122],
        ],
      ],
    },
  ],
};

function InteractivePeek({ initialStatus }: { initialStatus: "loading" | "ready" | "error" }) {
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState(initialStatus);
  if (!open) {
    return (
      <p data-testid="peek-closed" className="m-0 font-bold">
        Peek closed
      </p>
    );
  }
  return (
    <PeekPanel
      className="airplane"
      status={status}
      file={status === "ready" ? SAMPLE_FILE : null}
      onRetry={() => setStatus("ready")}
      onClose={() => setOpen(false)}
    />
  );
}

const meta: Meta<{ initialStatus: "loading" | "ready" | "error" }> = {
  title: "PowerUps/PeekPanel",
  render: ({ initialStatus }) => <InteractivePeek initialStatus={initialStatus} />,
  args: { initialStatus: "ready" },
};
export default meta;
type Story = StoryObj<{ initialStatus: "loading" | "ready" | "error" }>;

export const Ready: Story = {};
export const Loading: Story = { args: { initialStatus: "loading" } };
export const ErrorWithRetry: Story = { args: { initialStatus: "error" } };
