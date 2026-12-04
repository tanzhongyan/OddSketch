"use client";

import type { PowerUpId } from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  appCodeOf,
  type CosmeticsListOutput,
  type PowerUpsListOutput,
  type Profile,
} from "./ports";
import { useProfilePort, useShopPort } from "./ports-provider";
import { withEquipped, withPowerUpPurchase, withPurchase } from "./view-model";

const SHOP_KEY = ["shop", "list"] as const;
const POWER_UPS_KEY = ["shop", "power-ups"] as const;
export const PROFILE_KEY = ["profile", "me"] as const;
/** The balance in the top bar points pill, kept apart from the catalogue so a scenario never leaks. */
const BALANCE_KEY = ["shop", "balance"] as const;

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
  return useQuery({ queryKey: PROFILE_KEY, queryFn: () => port.me(), retry: 1 });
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
  return useMutation({
    mutationFn: (name: string) => port.rename(name),
    onSuccess: ({ handle }) => {
      client.setQueryData<Profile>(PROFILE_KEY, (old) => (old ? { ...old, handle } : old));
      void client.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });
}

/** The catalogue, inventory, power-ups and balance with redeem and equip actions that patch cache. */
export function useShop({ onAnnounce }: { onAnnounce?: (text: string) => void } = {}) {
  const port = useShopPort();
  const client = useQueryClient();
  const list = useQuery({ queryKey: SHOP_KEY, queryFn: () => port.list(), retry: 1 });
  const powerUps = useQuery({
    queryKey: POWER_UPS_KEY,
    queryFn: () => port.powerUps(),
    retry: 1,
  });

  const redeemCosmetic = useMutation({
    mutationFn: (input: { cosmeticId: string; idempotencyKey: string; name: string }) =>
      port.buy({ cosmeticId: input.cosmeticId, idempotencyKey: input.idempotencyKey }),
    onSuccess: (result, input) => {
      client.setQueryData<CosmeticsListOutput>(SHOP_KEY, (data) =>
        data ? { ...data, ...withPurchase(data, result) } : data,
      );
      client.setQueryData(BALANCE_KEY, result.balance);
      void client.invalidateQueries({ queryKey: POWER_UPS_KEY });
      onAnnounce?.(`Redeemed ${input.name}`);
    },
    onError: (error) => {
      if (appCodeOf(error) !== null) void client.invalidateQueries({ queryKey: SHOP_KEY });
    },
  });

  const redeemPowerUp = useMutation({
    mutationFn: (input: { powerUpId: PowerUpId; idempotencyKey: string; name: string }) =>
      port.buyPowerUp({ powerUpId: input.powerUpId, idempotencyKey: input.idempotencyKey }),
    onSuccess: (result, input) => {
      client.setQueryData<PowerUpsListOutput>(POWER_UPS_KEY, (data) =>
        data ? withPowerUpPurchase(data, input.powerUpId, result) : data,
      );
      client.setQueryData<CosmeticsListOutput>(SHOP_KEY, (data) =>
        data ? { ...data, balance: result.balance } : data,
      );
      client.setQueryData(BALANCE_KEY, result.balance);
      onAnnounce?.(`Redeemed ${input.name}`);
    },
    onError: (error) => {
      if (appCodeOf(error) !== null) {
        void client.invalidateQueries({ queryKey: POWER_UPS_KEY });
        void client.invalidateQueries({ queryKey: SHOP_KEY });
      }
    },
  });

  const equip = useMutation({
    mutationFn: (input: { cosmeticId: string; name: string }) => port.equip(input.cosmeticId),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: SHOP_KEY });
      const previous = client.getQueryData<CosmeticsListOutput>(SHOP_KEY);
      if (previous) {
        client.setQueryData<CosmeticsListOutput>(SHOP_KEY, {
          ...previous,
          inventory: withEquipped(previous.inventory, previous.catalogue, input.cosmeticId),
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) client.setQueryData(SHOP_KEY, context.previous);
      toast.error("Could not equip, try again");
    },
    onSuccess: (_result, input) => {
      onAnnounce?.(`Equipped ${input.name}`);
      void client.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });

  return { list, powerUps, buy: redeemCosmetic, redeemPowerUp, equip };
}

/** The viewer's points for the top bar pill; undefined until it loads. */
export function useBalance() {
  const port = useShopPort();
  return useQuery({
    queryKey: BALANCE_KEY,
    queryFn: async () => await port.balance(),
    retry: 1,
  });
}

/** The art of an equipped character from the catalogue, or null until it loads. */
export function useCharacterArt(characterId: string | null): string | null {
  const port = useShopPort();
  const list = useQuery({
    queryKey: SHOP_KEY,
    queryFn: () => port.list(),
    retry: 1,
    enabled: characterId !== null,
  });
  return list.data?.catalogue.find((item) => item.id === characterId)?.image ?? null;
}
