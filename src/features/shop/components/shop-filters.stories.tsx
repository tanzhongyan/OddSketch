import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { DEFAULT_FILTERS, type ShopFilters as Filters } from "../filters";
import { ShopFilters } from "./shop-filters";

function Interactive({ initial }: { initial: Filters }) {
  const [filters, setFilters] = useState(initial);
  return (
    <div className="flex flex-col gap-3">
      <ShopFilters filters={filters} onChange={setFilters} />
      <p className="m-0 text-sm" data-testid="filters-state">
        Kind {filters.kind}, rarity {filters.rarities.join(", ") || "any"}
      </p>
    </div>
  );
}

const meta: Meta<{ initial: Filters }> = {
  title: "Shop/ShopFilters",
  render: ({ initial }) => <Interactive initial={initial} />,
  args: { initial: DEFAULT_FILTERS },
};
export default meta;
type Story = StoryObj<{ initial: Filters }>;

export const All: Story = {};
export const Frames: Story = {
  args: { initial: { kind: "frame", rarities: [], sort: "sponsor" } },
};
export const LimitedAndEpic: Story = {
  args: { initial: { kind: "all", rarities: ["epic", "limited"], sort: "sponsor" } },
};
export const PowerUps: Story = {
  args: { initial: { kind: "power-up", rarities: [], sort: "sponsor" } },
};
