"use client";

import type { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "~/features/auth";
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

/** The account view of a Supabase user, with no balance until the real profile port exists. */
export function accountFromUser(user: User | null): Exclude<AccountView, { status: "loading" }> {
  if (!user || user.is_anonymous) return { status: "guest", balance: null };
  const provider = (user.app_metadata.providers as string[] | undefined)?.find(
    (p): p is "google" | "discord" => p === "google" || p === "discord",
  );
  if (!provider) return { status: "guest", balance: null };
  const meta = user.user_metadata as { full_name?: unknown; name?: unknown };
  const name = [meta.full_name, meta.name].find(
    (v): v is string => typeof v === "string" && v !== "",
  );
  return { status: "linked", handle: name ?? "Player", provider, character: null, balance: null };
}

/** The header account from the real Supabase session, for builds that do not use fixtures. */
export function useSessionAccount(): AccountView {
  const [view, setView] = useState<AccountView>({ status: "loading" });
  useEffect(() => {
    let client: ReturnType<typeof getSupabaseBrowserClient>;
    try {
      client = getSupabaseBrowserClient();
    } catch {
      setView({ status: "guest", balance: null });
      return;
    }
    void client.auth.getUser().then(({ data }) => setView(accountFromUser(data.user)));
    const { data } = client.auth.onAuthStateChange((_event, session) =>
      setView(accountFromUser(session?.user ?? null)),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return view;
}
