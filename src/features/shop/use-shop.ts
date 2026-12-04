"use client";

import {
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  type DisplayNameCheck,
  type PowerUpId,
} from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  appCodeOf,
  type CosmeticsListOutput,
  type PowerUpsListOutput,
  type Profile,
} from "./ports";
import { scopedKey, usePortsScope, useProfilePort, useShopPort } from "./ports-provider";
import { withEquipped, withPowerUpPurchase, withPurchase } from "./view-model";

const LIST = ["shop", "list"] as const;
const POWER_UPS = ["shop", "power-ups"] as const;
/** The live profile's cache key. Fake ports keep their profile under a scoped key. */
export const PROFILE_KEY = ["profile", "me"] as const;
/** The balance in the top bar points pill, kept apart from the catalogue so a scenario never leaks. */
const BALANCE = ["shop", "balance"] as const;

const REDEEM_MESSAGES: Record<string, string> = {
  insufficient_points: "Not enough points",
  sold_out: "Someone got the last one",
  not_for_sale: "This one is no longer for sale",
  already_owned: "You already have this",
  held_limit: "You already hold 10 of these",
};

/** The plain sentence for a failed redeem, from the contract app code. */
export function redeemErrorMessage(error: unknown): string {
  const code = appCodeOf(error);
  return (code && REDEEM_MESSAGES[code]) ?? "Could not redeem that. Try again in a moment.";
}

/** The viewer's profile, shared by the shop and the profile page. */
export function useMe() {
  const port = useProfilePort();
  const scope = usePortsScope();
  return useQuery({ queryKey: scopedKey(PROFILE_KEY, scope), queryFn: () => port.me(), retry: 1 });
}

const NAME_CHECK_MESSAGES: Record<Exclude<DisplayNameCheck, { ok: true }>["reason"], string> = {
  length: `Use ${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters.`,
  characters: "Use letters, numbers, spaces, _ or - only.",
  blocked: "Pick a friendlier name.",
};

/** The plain sentence for a name `checkDisplayName` refused, shown before anything is sent. */
export function nameCheckMessage(check: Exclude<DisplayNameCheck, { ok: true }>): string {
  return NAME_CHECK_MESSAGES[check.reason];
}

const RENAME_MESSAGES: Record<string, string> = {
  name_invalid: "That name can't be used. Try another one.",
  rate_limited: "You can change your name 3 times a day. Try again tomorrow.",
};

/** The plain sentence for a failed rename, from the contract app code. */
export function renameErrorMessage(error: unknown): string {
  const code = appCodeOf(error);
  return (code && RENAME_MESSAGES[code]) ?? "Could not save your name. Try again in a moment.";
}

/** profile.rename: on success the cached profile, and so the header, shows the new name at once. */
export function useRename() {
  const port = useProfilePort();
  const client = useQueryClient();
  const profileKey = scopedKey(PROFILE_KEY, usePortsScope());
  return useMutation({
    mutationFn: (name: string) => port.rename(name),
    onSuccess: ({ handle }) => {
      client.setQueryData<Profile>(profileKey, (old) => (old ? { ...old, handle } : old));
      void client.invalidateQueries({ queryKey: profileKey });
    },
  });
}

/** The catalogue, inventory, power-ups and balance with redeem and equip actions that patch cache. */
export function useShop({ onAnnounce }: { onAnnounce?: (text: string) => void } = {}) {
  const port = useShopPort();
  const client = useQueryClient();
  const scope = usePortsScope();
  const shopKey = scopedKey(LIST, scope);
  const powerUpsKey = scopedKey(POWER_UPS, scope);
  const balanceKey = scopedKey(BALANCE, scope);
  const profileKey = scopedKey(PROFILE_KEY, scope);
  const list = useQuery({ queryKey: shopKey, queryFn: () => port.list(), retry: 1 });
  const powerUps = useQuery({
    queryKey: powerUpsKey,
    queryFn: () => port.powerUps(),
    retry: 1,
  });

  const redeemCosmetic = useMutation({
    mutationFn: (input: { cosmeticId: string; idempotencyKey: string; name: string }) =>
      port.buy({ cosmeticId: input.cosmeticId, idempotencyKey: input.idempotencyKey }),
    onSuccess: (result, input) => {
      client.setQueryData<CosmeticsListOutput>(shopKey, (data) =>
        data ? { ...data, ...withPurchase(data, result) } : data,
      );
      client.setQueryData(balanceKey, result.balance);
      void client.invalidateQueries({ queryKey: powerUpsKey });
      onAnnounce?.(`Redeemed ${input.name}`);
    },
    onError: (error) => {
      if (appCodeOf(error) !== null) void client.invalidateQueries({ queryKey: shopKey });
    },
  });

  const redeemPowerUp = useMutation({
    mutationFn: (input: { powerUpId: PowerUpId; idempotencyKey: string; name: string }) =>
      port.buyPowerUp({ powerUpId: input.powerUpId, idempotencyKey: input.idempotencyKey }),
    onSuccess: (result, input) => {
      client.setQueryData<PowerUpsListOutput>(powerUpsKey, (data) =>
        data ? withPowerUpPurchase(data, input.powerUpId, result) : data,
      );
      client.setQueryData<CosmeticsListOutput>(shopKey, (data) =>
        data ? { ...data, balance: result.balance } : data,
      );
      client.setQueryData(balanceKey, result.balance);
      onAnnounce?.(`Redeemed ${input.name}`);
    },
    onError: (error) => {
      if (appCodeOf(error) !== null) {
        void client.invalidateQueries({ queryKey: powerUpsKey });
        void client.invalidateQueries({ queryKey: shopKey });
      }
    },
  });

  const equip = useMutation({
    mutationFn: (input: { cosmeticId: string; name: string }) => port.equip(input.cosmeticId),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: shopKey });
      const previous = client.getQueryData<CosmeticsListOutput>(shopKey);
      if (previous) {
        client.setQueryData<CosmeticsListOutput>(shopKey, {
          ...previous,
          inventory: withEquipped(previous.inventory, previous.catalogue, input.cosmeticId),
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) client.setQueryData(shopKey, context.previous);
      toast.error("Could not equip, try again");
    },
    onSuccess: (_result, input) => {
      onAnnounce?.(`Equipped ${input.name}`);
      void client.invalidateQueries({ queryKey: profileKey });
    },
  });

  return { list, powerUps, buy: redeemCosmetic, redeemPowerUp, equip };
}

/** The viewer's points for the top bar pill; undefined until it loads. */
export function useBalance() {
  const port = useShopPort();
  const scope = usePortsScope();
  return useQuery({
    queryKey: scopedKey(BALANCE, scope),
    queryFn: async () => await port.balance(),
    retry: 1,
  });
}

/** The art of an equipped character from the catalogue, or null until it loads. */
export function useCharacterArt(characterId: string | null): string | null {
  const port = useShopPort();
  const scope = usePortsScope();
  const list = useQuery({
    queryKey: scopedKey(LIST, scope),
    queryFn: () => port.list(),
    retry: 1,
    enabled: characterId !== null,
  });
  return list.data?.catalogue.find((item) => item.id === characterId)?.image ?? null;
}
