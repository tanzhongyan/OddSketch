import type { Meta, StoryObj } from "@storybook/react";
import type { Scenario } from "../fixtures";
import { PortsProvider } from "../ports-provider";
import { ShopClient } from "./shop-client";

const meta: Meta<{ scenario: Scenario }> = {
  title: "Shop/ShopClient",
  render: ({ scenario }) => (
    <PortsProvider key={scenario} scenario={scenario}>
      <ShopClient />
    </PortsProvider>
  ),
  args: { scenario: "ok" },
  parameters: { layout: "fullscreen" },
};
export default meta;
type Story = StoryObj<{ scenario: Scenario }>;

export const Linked: Story = {};
export const Guest: Story = { args: { scenario: "guest" } };
export const Empty: Story = { args: { scenario: "empty" } };
export const Failing: Story = { args: { scenario: "error" } };
