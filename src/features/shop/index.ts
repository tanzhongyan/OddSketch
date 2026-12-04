// Pure exports: safe for server code and client code alike.

// UI exports
export { ProfilePortrait, sceneOf } from "./components/cosmetic-scene";
export { ItemThumb } from "./components/item-art";
export { ItemCard, ShopCardShell, StatusBadge, TryOnTitle } from "./components/item-card";
export { PointsPill } from "./components/points-pill";
export { RarityTag } from "./components/rarity-tag";
export { ShopSkeleton } from "./components/shop-client";
export { ShopClosed } from "./components/shop-closed";
export { ShopScreen } from "./components/shop-screen";
export { useStatusRegion } from "./components/status-region";
export {
  createFixturePorts,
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
  PowerUpOffer,
  Profile,
  ProfilePort,
  ShopPort,
} from "./ports";
export { PortsProvider, useProfilePort } from "./ports-provider";
export { shopFlagFromQuery } from "./server/flag";
export {
  nameCheckMessage,
  PROFILE_KEY,
  renameErrorMessage,
  useBalance,
  useCharacterArt,
  useMe,
  useRename,
  useShop,
} from "./use-shop";
export {
  cosmeticEntry,
  equippedOf,
  type ItemAction,
  type ItemState,
  itemState,
  KIND_LABEL,
  lookOf,
  sortItems,
} from "./view-model";
