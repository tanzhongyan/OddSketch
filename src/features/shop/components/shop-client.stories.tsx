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

export const All: Story = {};
export const Filtered: Story = {
  args: { initialFilters: { kind: "frame", rarities: ["limited"] } },
};
export const EmptyFilter: Story = {
  args: { initialFilters: { kind: "pen", rarities: ["unobtainable"] } },
};
export const Guest: Story = { args: { scenario: "guest" } };
export const Loading: Story = { args: { scenario: "slow" } };
export const Empty: Story = { args: { scenario: "empty" } };
export const Failing: Story = { args: { scenario: "error" } };
