import {
  POWER_UP_DEFS,
  POWER_UP_SEED_PRICES,
  type PowerUpId,
  type PowerUpOffer,
} from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useRef, useState } from "react";
import { RedeemDialog, type RedeemStatus } from "~/shared/components/crayon/redeem-dialog";
import { costOf } from "../effects";
import { PowerUpButton } from "./power-up-button";

const makeOffer = (id: PowerUpId, extra: Partial<PowerUpOffer> = {}): PowerUpOffer => ({
  id,
  ...POWER_UP_DEFS[id],
  modes: [...POWER_UP_DEFS[id].modes],
  pricePoints: POWER_UP_SEED_PRICES[id],
  held: 0,
  freeToday: 0,
  ...extra,
});

interface StoryProps {
  offers: PowerUpOffer[];
  balance?: number;
  used?: boolean;
  isLinked?: boolean;
  usesLeftToday?: number;
  loading?: boolean;
  dialogStatus?: RedeemStatus;
  dialogError?: string;
  placement?: "center" | "sheet";
}

function InteractivePowerUp({
  offers,
  balance = 500,
  used: initialUsed = false,
  isLinked = true,
  usesLeftToday = 3,
  loading = false,
  dialogStatus = "idle",
  dialogError,
  placement = "center",
}: StoryProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<PowerUpOffer | null>(null);
  const [used, setUsed] = useState(initialUsed);
  const [notice, setNotice] = useState<string>("");

  const handleCancel = () => {
    setSelected(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleRedeem = () => {
    if (!selected) return;
    setNotice(`Redeemed ${selected.name}`);
    setUsed(true);
    setSelected(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };

  return (
    <div className="flex flex-col items-start gap-3">
      <PowerUpButton
        buttonRef={triggerRef}
        offers={offers}
        used={used}
        isLinked={isLinked}
        usesLeftToday={usesLeftToday}
        loading={loading}
        onPick={(id) => {
          const match = offers.find((entry) => entry.id === id) ?? null;
          setSelected(match);
        }}
      />
      {notice ? (
        <p role="status" className="m-0 font-bold text-success">
          {notice}
        </p>
      ) : null}
      <RedeemDialog
        open={selected !== null}
        reward={selected?.name ?? ""}
        detail={selected?.effect ?? ""}
        cost={selected ? costOf(selected) : { kind: "points", price: 0 }}
        balance={balance}
        status={dialogStatus}
        error={dialogError}
        placement={placement}
        onRedeem={handleRedeem}
        onCancel={handleCancel}
      />
    </div>
  );
}

const defaultOffers = [makeOffer("peek"), makeOffer("hint"), makeOffer("extra_time")];

const meta: Meta<StoryProps> = {
  title: "PowerUps/PowerUpButton",
  render: (args) => <InteractivePowerUp {...args} />,
  args: {
    offers: defaultOffers,
    balance: 500,
    used: false,
    isLinked: true,
    usesLeftToday: 3,
    loading: false,
  },
};
export default meta;
type Story = StoryObj<StoryProps>;

export const ReadyPoints: Story = {};
export const FreeToday: Story = {
  args: { offers: [makeOffer("peek", { freeToday: 1 }), makeOffer("hint")] },
};
export const HeldOffer: Story = {
  args: { offers: [makeOffer("peek", { held: 3 }), makeOffer("hint", { held: 1 })] },
};
export const TooPoor: Story = { args: { balance: 40 } };
export const Pending: Story = { args: { dialogStatus: "pending" } };
export const ErrorState: Story = {
  args: {
    dialogStatus: "error",
    dialogError: "Could not redeem that power-up. Try again.",
  },
};
export const RoomSheet: Story = { args: { placement: "sheet" } };
export const Used: Story = { args: { used: true } };
export const Guest: Story = { args: { isLinked: false } };
export const NoneLeft: Story = { args: { usesLeftToday: 0 } };
export const Loading: Story = { args: { loading: true } };
