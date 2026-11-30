// Pure exports: safe for server code and client code alike.

// UI exports
export { ItemArt } from "./components/item-art";
export { ItemCard } from "./components/item-card";
export { PointsPill } from "./components/points-pill";
export { ShopSkeleton } from "./components/shop-client";
export { ShopClosed } from "./components/shop-closed";
export { ShopScreen } from "./components/shop-screen";
export { useStatusRegion } from "./components/status-region";
export {
  FIXTURE_CATALOGUE,
  parseScenario,
  type Scenario,
} from "./fixtures";
export type {
  BuyInput,
  Cosmetic,
  CosmeticKind,
  CosmeticsListOutput,
  DailyHistory,
  Equipped,
  InventoryItem,
  Ports,
  Profile,
  ProfilePort,
  ShopPort,
} from "./ports";
export { PortsProvider, useProfilePort } from "./ports-provider";
export { isShopEnabled, shopFlagFromQuery } from "./server/flag";
export { PROFILE_KEY, SHOP_KEY, useMe, useShop } from "./use-shop";
export {
  equippedOf,
  groupByKind,
  type ItemContext,
  type ItemState,
  itemState,
  KIND_LABEL,
} from "./view-model";
