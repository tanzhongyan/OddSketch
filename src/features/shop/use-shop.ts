"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { appCodeOf, type CosmeticsListOutput } from "./ports";
import { useProfilePort, useShopPort } from "./ports-provider";
import { withEquipped, withPurchase } from "./view-model";

export const SHOP_KEY = ["shop", "list"] as const;
export const PROFILE_KEY = ["profile", "me"] as const;
/** The balance in the top bar points pill, kept apart from the catalogue so a scenario never leaks. */
const BALANCE_KEY = ["shop", "balance"] as const;

const BUY_MESSAGES: Record<string, string> = {
  insufficient_points: "Not enough points",
  sold_out: "Someone got the last one",
  already_owned: "You already have this",
  link_required: "Link an account to buy",
};

/** The plain sentence for a failed buy, from the contract app code. */
export function buyErrorMessage(error: unknown): string {
  const code = appCodeOf(error);
  return (code && BUY_MESSAGES[code]) ?? "Could not buy that. Try again in a moment.";
}

/** The viewer's profile, shared by the shop and the profile page. */
export function useMe() {
  const port = useProfilePort();
  return useQuery({ queryKey: PROFILE_KEY, queryFn: () => port.me(), retry: 1 });
}

/** The catalogue, inventory and balance with buy and equip actions that patch the cached list. */
export function useShop({ onAnnounce }: { onAnnounce?: (text: string) => void } = {}) {
  const port = useShopPort();
  const client = useQueryClient();
  const list = useQuery({ queryKey: SHOP_KEY, queryFn: () => port.list(), retry: 1 });

  const buy = useMutation({
    mutationFn: (input: { cosmeticId: string; idempotencyKey: string; name: string }) =>
      port.buy({ cosmeticId: input.cosmeticId, idempotencyKey: input.idempotencyKey }),
    onSuccess: (result, input) => {
      client.setQueryData<CosmeticsListOutput>(SHOP_KEY, (data) =>
        data ? { ...data, ...withPurchase(data, result) } : data,
      );
      client.setQueryData(BALANCE_KEY, result.balance);
      onAnnounce?.(`Bought ${input.name}`);
    },
    onError: (error) => {
      if (appCodeOf(error) !== null) void client.invalidateQueries({ queryKey: SHOP_KEY });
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

  return { list, buy, equip };
}

/** The viewer's points for the top bar pill; undefined until it loads. */
export function useBalance() {
  const port = useShopPort();
  return useQuery({
    queryKey: BALANCE_KEY,
    queryFn: async () => (await port.list()).balance,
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
