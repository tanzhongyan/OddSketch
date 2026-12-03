import type { Meta, StoryObj } from "@storybook/react";
import { useRef, useState } from "react";
import { STARTER_SET } from "~/features/cosmetics";
import { type CosmeticKind, FIXTURE_CATALOGUE, type InventoryItem } from "~/features/shop";
import { pickerOf, slotsOf } from "../view-model";
import { CosmeticPicker } from "./cosmetic-picker";
import { InventoryGrid } from "./inventory-grid";

const starters: InventoryItem[] = Object.values(STARTER_SET).map((id) => ({
  cosmeticId: id,
  source: "starter",
  equipped: true,
  revoked: false,
  suspended: false,
}));

const full: InventoryItem[] = [
  ...starters,
  {
    cosmeticId: "toast-ghost",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
  {
    cosmeticId: "hourglass-pencil",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
  {
    cosmeticId: "washi-tape",
    source: "shop",
    equipped: false,
    revoked: false,
    suspended: false,
  },
];

const withRefunded: InventoryItem[] = [
  ...full,
  {
    cosmeticId: "sticker-sheet",
    source: "shop",
    equipped: false,
    revoked: true,
    suspended: false,
  },
  {
    cosmeticId: "gold-sticker-pack",
    source: "sponsor",
    equipped: false,
    revoked: false,
    suspended: true,
  },
];

const meta: Meta<typeof InventoryGrid> = {
  title: "Profile/InventoryGrid",
  component: InventoryGrid,
  args: {
    slots: slotsOf(FIXTURE_CATALOGUE, starters, STARTER_SET),
    onOpen: () => {},
  },
};
export default meta;
type Story = StoryObj<typeof InventoryGrid>;

export const StarterOnly: Story = {};
export const Full: Story = {
  args: { slots: slotsOf(FIXTURE_CATALOGUE, full, STARTER_SET) },
};
export const WithRefunded: Story = {
  args: { slots: slotsOf(FIXTURE_CATALOGUE, withRefunded, STARTER_SET) },
};

/** Slots and the picker wired as the profile does, with equips kept in local state. */
function WithPickerStory() {
  const [open, setOpen] = useState<CosmeticKind | null>(null);
  const [equipped, setEquipped] = useState<Partial<Record<CosmeticKind, string>>>(STARTER_SET);
  const openerRef = useRef<HTMLElement | null>(null);
  const kind = open ?? "pen";
  return (
    <>
      <InventoryGrid
        slots={slotsOf(FIXTURE_CATALOGUE, full, equipped)}
        onOpen={(next, opener) => {
          openerRef.current = opener;
          setOpen(next);
        }}
      />
      <CosmeticPicker
        kind={kind}
        open={open !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setOpen(null);
        }}
        returnFocusTo={openerRef}
        tiles={pickerOf(kind, FIXTURE_CATALOGUE, full, equipped, "2026-12-01")}
        pendingId={null}
        onEquip={(item) => setEquipped((prev) => ({ ...prev, [item.kind]: item.id }))}
      />
    </>
  );
}

export const WithPicker: Story = {
  render: () => <WithPickerStory />,
};
