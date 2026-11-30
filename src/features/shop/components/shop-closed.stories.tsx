import type { Meta, StoryObj } from "@storybook/react";
import { ShopClosed } from "./shop-closed";

const meta: Meta<typeof ShopClosed> = { title: "Shop/ShopClosed", component: ShopClosed };
export default meta;
type Story = StoryObj<typeof ShopClosed>;

export const Default: Story = {};
