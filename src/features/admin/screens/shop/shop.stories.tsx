import {
  type CosmeticKind,
  type CosmeticRarity,
  type ItemState,
  routeFixtures,
} from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { ItemForm } from "./item-form";
import { PowerUpsView } from "./powerups-view";
import { adminItemToFormValues } from "./shop-helpers";
import { ShopListView } from "./shop-list-view";

const sampleItem = routeFixtures["admin.catalog.list"].items[0] ?? {
  id: "big-spoon",
  kind: "tool" as const,
  name: "Big Spoon",
  description: "Silver dinner spoon taped to a stick",
  image: "/cosmetics/big-spoon.svg",
  rarity: "common" as const,
  obtain: "points" as const,
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
  unitsSold: 12,
  state: "on_sale" as const,
  retiredAt: null,
};

const meta: Meta = {
  title: "Admin/ShopAndPowerUps",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const ItemList: StoryObj = {
  render: () => {
    const [kind, setKind] = useState<CosmeticKind | "all">("all");
    const [rarity, setRarity] = useState<CosmeticRarity | "all">("all");
    const [state, setState] = useState<ItemState | "all">("all");
    const [search, setSearch] = useState("");
    return (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/shop"
      >
        <ShopListView
          kindFilter={kind}
          rarityFilter={rarity}
          stateFilter={state}
          search={search}
          onKindChange={setKind}
          onRarityChange={setRarity}
          onStateChange={setState}
          onSearchChange={setSearch}
          rows={[
            sampleItem,
            {
              ...sampleItem,
              id: "chonk-digger",
              name: "Chonk Digger",
              rarity: "limited",
              pricePoints: 2800,
              stock: 25,
              unitsSold: 225,
              endsAt: "2027-01-31",
            },
          ]}
        />
      </AdminShell>
    );
  },
};

export const EditFormStaff: StoryObj = {
  render: () => (
    <AdminShell userId="u-1" handle="Quiet Badger 1024" adminRole="staff" currentPath="/admin/shop">
      <h1 className="m-0 font-heading text-4xl">Edit Big Spoon (Staff)</h1>
      <ItemForm
        mode="edit"
        isSuperAdmin={false}
        initialValues={adminItemToFormValues(sampleItem)}
        unitsSold={12}
        serverErrors={{ stock: "Stock cannot be below 12 sold" }}
        onSubmit={() => {}}
        onRetire={() => {}}
      />
    </AdminShell>
  ),
};

export const EditFormSuperAdmin: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-1"
      handle="Moody Teapot 4821"
      adminRole="super_admin"
      currentPath="/admin/shop"
    >
      <h1 className="m-0 font-heading text-4xl">Edit Goldie (Super admin)</h1>
      <ItemForm
        mode="edit"
        isSuperAdmin
        initialValues={{
          ...adminItemToFormValues(sampleItem),
          id: "goldie",
          name: "Goldie",
          kind: "character",
          rarity: "unobtainable",
          obtain: "sponsor",
          pricePoints: "",
          sponsorTier: "sgd-15",
          image: "/cosmetics/goldie.svg",
        }}
        unitsSold={4}
        onSubmit={() => {}}
        onRetire={() => {}}
      />
    </AdminShell>
  ),
};

export const PowerUps: StoryObj = {
  render: () => {
    const [range, setRange] = useState({ from: "2026-10-22", to: "2026-11-20" });
    return (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/shop/power-ups"
      >
        <PowerUpsView
          from={range.from}
          to={range.to}
          today="2026-11-20"
          onRangeChange={setRange}
          powerUps={routeFixtures["admin.powerups.list"]}
          onSave={() => {}}
        />
      </AdminShell>
    );
  },
};
