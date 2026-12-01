"use client";

import { useBalance, useCharacterArt, useMe } from "~/features/shop";

export type AccountView =
  | { status: "loading" }
  | { status: "guest"; balance: number | null }
  | {
      status: "linked";
      handle: string;
      provider: "google" | "discord";
      /** The equipped character's art, or null to fall back to the handle's first letter. */
      character: string | null;
      balance: number | null;
    };

/** Who is signed in, for the header: the profile and the balance from the shop hooks. */
export function useAccount(): AccountView {
  const me = useMe();
  const balance = useBalance();
  const profile = me.data;
  const character = useCharacterArt(profile?.linked ? profile.equipped.character : null);
  const points = balance.data ?? null;

  if (me.isPending) return { status: "loading" };
  if (!profile?.linked || !profile.provider) return { status: "guest", balance: points };
  return {
    status: "linked",
    handle: profile.handle,
    provider: profile.provider,
    character,
    balance: points,
  };
}
