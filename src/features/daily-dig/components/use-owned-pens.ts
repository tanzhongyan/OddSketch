"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FIXTURE_PORTS } from "~/shared/lib/fixture-ports";
import { useTRPCClient } from "~/trpc/react";

const LIST_KEY = ["cosmetics", "list"] as const;
const STARTER_PEN = "plain-crayon";

/**
 * The pens the viewer owns besides the starter, the equipped pen, and a way to equip another one.
 * A guest, a failed call or fixture ports give no owned pens, so the toolbar shows no pen group.
 */
export function useOwnedPens() {
  const client = useTRPCClient();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: LIST_KEY,
    queryFn: () => client.cosmetics.list.query(undefined),
    retry: 1,
    staleTime: 60_000,
    enabled: !FIXTURE_PORTS,
  });
  const equip = useMutation({
    mutationFn: (cosmeticId: string) => client.cosmetics.equip.mutate({ cosmeticId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LIST_KEY }),
  });

  const usable = new Set(
    data?.inventory.filter((row) => !row.revoked && !row.suspended).map((row) => row.cosmeticId),
  );
  const pens = (data?.catalogue ?? [])
    .filter((item) => item.kind === "pen" && item.obtain !== "starter" && usable.has(item.id))
    .map(({ id, name, rarity }) => ({ id, name, rarity }));
  const selectedPen =
    data?.catalogue.find(
      (item) =>
        item.kind === "pen" &&
        data.inventory.some((row) => row.cosmeticId === item.id && row.equipped),
    )?.id ?? STARTER_PEN;

  return {
    pens,
    selectedPen,
    pickPen: (cosmeticId: string) => equip.mutate(cosmeticId),
  };
}
