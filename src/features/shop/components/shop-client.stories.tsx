import type { Meta, StoryObj } from "@storybook/react";
import type { ShopFilters } from "../filters";
import type { Scenario } from "../fixtures";
import { PortsProvider } from "../ports-provider";
import { ShopClient } from "./shop-client";

const meta: Meta<{ scenario: Scenario; initialFilters?: ShopFilters }> = {
  title: "Shop/ShopClient",
  render: ({ scenario, initialFilters }) => (
    <PortsProvider key={scenario} scenario={scenario}>
      <ShopClient initialFilters={initialFilters} />
    </PortsProvider>
  ),
  args: { scenario: "ok" },
  parameters: {
    layout: "fullscreen",
    nextjs: { appDirectory: true, navigation: { pathname: "/shop" } },
  },
};
export default meta;
type Story = StoryObj<{ scenario: Scenario; initialFilters?: ShopFilters }>;

/** The default view: one group per item type, each with a heading and a rule, sponsors first as featured tiles. */
export const All: Story = {};
export const AllDark: Story = { globals: { theme: "dark" } };
export const Filtered: Story = {
  args: { initialFilters: { kind: "frame", rarities: ["limited"], sort: "type" } },
};
export const EmptyFilter: Story = {
  args: { initialFilters: { kind: "pen", rarities: ["unobtainable"], sort: "type" } },
};
export const Characters: Story = {
  args: { initialFilters: { kind: "character", rarities: [], sort: "type" } },
};
export const SortedByRarity: Story = {
  args: { initialFilters: { kind: "all", rarities: [], sort: "rarity" } },
};
export const Guest: Story = { args: { scenario: "guest" } };
export const Loading: Story = { args: { scenario: "slow" } };
export const Empty: Story = { args: { scenario: "empty" } };
export const Failing: Story = { args: { scenario: "error" } };
