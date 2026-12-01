// Pure exports: safe for server code and client code alike.

// UI exports
export { ProfilePortrait, sceneOf } from "./components/cosmetic-scene";
export { ItemThumb } from "./components/item-art";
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
export {
  PROFILE_KEY,
  SHOP_KEY,
  useBalance,
  useCharacterArt,
  useMe,
  useShop,
} from "./use-shop";
export { lookOf } from "./view-model";
