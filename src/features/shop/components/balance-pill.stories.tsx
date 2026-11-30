import type { Meta, StoryObj } from "@storybook/react";
import { BalancePill } from "./balance-pill";

const meta: Meta<typeof BalancePill> = { title: "Shop/BalancePill", component: BalancePill };
export default meta;
type Story = StoryObj<typeof BalancePill>;

export const Normal: Story = { args: { balance: 1240 } };
export const Zero: Story = { args: { balance: 0 } };
export const Loading: Story = { args: { balance: null } };
