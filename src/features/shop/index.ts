// Pure exports: safe for server code and client code alike.

// UI exports
export { BalancePill } from "./components/balance-pill";
export { BuyDialog, BuyPanel } from "./components/buy-dialog";
export { ItemArt } from "./components/item-art";
export { ItemCard } from "./components/item-card";
export { ShopClient, ShopSkeleton } from "./components/shop-client";
export { ShopClosed } from "./components/shop-closed";
export { ShopScreen } from "./components/shop-screen";
export { ShopSection } from "./components/shop-section";
export { useStatusRegion } from "./components/status-region";
export {
  createFixturePorts,
  FIXTURE_CATALOGUE,
  memoryStore,
  parseScenario,
  SCENARIOS,
  type Scenario,
} from "./fixtures";
export {
  appCodeOf,
  type BuyInput,
  type Cosmetic,
  type CosmeticKind,
  type CosmeticsListOutput,
  type DailyHistory,
  type Equipped,
  type InventoryItem,
  PortError,
  type Ports,
  type Profile,
  type ProfilePort,
  type ShopPort,
} from "./ports";
export { PortsProvider, useProfilePort, useShopPort } from "./ports-provider";
export { isShopEnabled, shopFlagFromQuery } from "./server/flag";
export { buyErrorMessage, PROFILE_KEY, SHOP_KEY, useMe, useShop } from "./use-shop";
export {
  afterBalance,
  canAfford,
  createKeySource,
  equippedOf,
  groupByKind,
  type ItemContext,
  type ItemState,
  itemState,
  KIND_LABEL,
  KIND_ORDER,
  pointsShort,
  withEquipped,
  withPurchase,
} from "./view-model";
