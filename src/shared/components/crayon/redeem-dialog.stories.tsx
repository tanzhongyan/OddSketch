import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { CrayonButton } from "./crayon-button";
import { RedeemDialog, type RedeemDialogProps, type RedeemStatus } from "./redeem-dialog";

type Args = Omit<RedeemDialogProps, "open" | "onRedeem" | "onCancel"> & {
  /** What pressing Redeem does in the story. */
  onPress: "close" | "pending" | "error";
};

/** An opener button and the dialog, so focus return and Escape can be tried for real. */
function Demo({ onPress, status: initial, ...props }: Args) {
  const [open, setOpen] = useState(true);
  const [status, setStatus] = useState<RedeemStatus>(initial);
  const [done, setDone] = useState<string | null>(null);
  return (
    <div className="flex min-h-[80dvh] flex-col items-start gap-3">
      <CrayonButton
        tone="daily"
        onClick={() => {
          setStatus(initial);
          setDone(null);
          setOpen(true);
        }}
      >
        Open {props.reward}
      </CrayonButton>
      <p role="status" className="m-0">
        {done}
      </p>
      <RedeemDialog
        {...props}
        open={open}
        status={status}
        onRedeem={() => {
          if (onPress === "close") {
            setOpen(false);
            setDone(`Redeemed ${props.reward}`);
          } else setStatus(onPress);
        }}
        onCancel={() => setOpen(false)}
      />
    </div>
  );
}

const meta: Meta<Args> = {
  title: "Crayon/RedeemDialog",
  render: (args) => <Demo {...args} />,
  args: {
    reward: "Peek",
    detail: "See how real people drew the deepest answer.",
    cost: { kind: "points", price: 150 },
    balance: 520,
    status: "idle",
    onPress: "close",
  },
};
export default meta;
type Story = StoryObj<Args>;

export const Points: Story = {};
export const FreeToday: Story = { args: { cost: { kind: "free" } } };
export const Held: Story = { args: { cost: { kind: "held", held: 3 } } };
export const TooPoor: Story = { args: { balance: 40 } };
export const Pending: Story = { args: { onPress: "pending" } };
export const Failed: Story = {
  args: {
    status: "error",
    error: "Could not reach the server. Try again.",
    onPress: "error",
  },
};
export const SheetOnPhone: Story = {
  args: { placement: "sheet" },
  parameters: { viewport: { defaultViewport: "mobile1" } },
};
export const Cosmetic: Story = {
  args: {
    reward: "Washi Tape",
    detail: "Four corners of striped tape.",
    cost: { kind: "points", price: 300 },
  },
};
