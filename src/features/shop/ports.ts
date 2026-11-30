import type {
  AppErrorCode,
  CosmeticsListOutput,
  DailyHistory,
  Equipped,
  InventoryItem,
  Profile,
} from "@repo/shared/contract";

export type {
  AppErrorCode,
  Cosmetic,
  CosmeticKind,
  CosmeticsListOutput,
  DailyHistory,
  Equipped,
  InventoryItem,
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
  return error instanceof PortError ? error.appCode : null;
}

export interface BuyInput {
  cosmeticId: string;
  idempotencyKey: string;
}

/** cosmetics.list, cosmetics.buy and cosmetics.equip. */
export interface ShopPort {
  list(): Promise<CosmeticsListOutput>;
  buy(input: BuyInput): Promise<{ balance: number; item: InventoryItem }>;
  equip(cosmeticId: string): Promise<{ equipped: Equipped }>;
}

/** profile.me, daily.history and the streak read of daily.summary. */
export interface ProfilePort {
  me(): Promise<Profile>;
  history(limit: number): Promise<DailyHistory>;
  /** The streak of the latest played date, 0 when none. */
  streak(): Promise<number>;
}

export interface Ports {
  shop: ShopPort;
  profile: ProfilePort;
}
