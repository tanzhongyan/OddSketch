import {
  APP_ERROR_CODES,
  type AppErrorCode,
  type CosmeticsListOutput,
  type DailyHistory,
  type Equipped,
  type InventoryItem,
  type PowerUpId,
  type PowerUpsListOutput,
  type Profile,
} from "@repo/shared/contract";

export type {
  AppErrorCode,
  Cosmetic,
  CosmeticKind,
  CosmeticsListOutput,
  DailyHistory,
  Equipped,
  InventoryItem,
  PowerUpOffer,
  PowerUpsListOutput,
  Profile,
} from "@repo/shared/contract";

/** A failed call that carries the contract `appCode`, the same shape the tRPC adapter will raise. */
export class PortError extends Error {
  readonly appCode: AppErrorCode | null;

  constructor(appCode: AppErrorCode | null, message = appCode ?? "port_error") {
    super(message);
    this.name = "PortError";
    this.appCode = appCode;
  }
}

/** The app code of a thrown value, or null when it carries none. */
export function appCodeOf(error: unknown): AppErrorCode | null {
  if (error instanceof PortError) return error.appCode;
  if (typeof error !== "object" || error === null || !("data" in error)) return null;
  const appCode = (error as { data?: { appCode?: unknown } }).data?.appCode;
  return APP_ERROR_CODES.find((code) => code === appCode) ?? null;
}

export interface BuyInput {
  cosmeticId: string;
  idempotencyKey: string;
}

export interface PowerUpBuyInput {
  powerUpId: PowerUpId;
  idempotencyKey: string;
}

/** cosmetics.list, cosmetics.buy, cosmetics.equip, powerups.list and powerups.buy. */
export interface ShopPort {
  list(): Promise<CosmeticsListOutput>;
  /** points.balance: the viewer's points, without the catalogue. */
  balance(): Promise<number>;
  buy(input: BuyInput): Promise<{ balance: number; item: InventoryItem }>;
  equip(cosmeticId: string): Promise<{ equipped: Equipped }>;
  powerUps(): Promise<PowerUpsListOutput>;
  buyPowerUp(input: PowerUpBuyInput): Promise<{ balance: number; held: number }>;
}

/** profile.me, profile.rename, daily.history and the streak read of daily.summary. */
export interface ProfilePort {
  me(): Promise<Profile>;
  /** Rejects with `name_invalid` or `rate_limited`. */
  rename(name: string): Promise<{ handle: string }>;
  history(limit: number): Promise<DailyHistory>;
  /** The streak of the latest played date, 0 when none. */
  streak(): Promise<number>;
}

export interface Ports {
  shop: ShopPort;
  profile: ProfilePort;
}
