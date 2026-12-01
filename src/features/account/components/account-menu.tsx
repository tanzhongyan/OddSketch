"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LogIn } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getSupabaseBrowserClient,
  type MergeGuest,
  type SignInSettle,
  signOut,
  useSignIn,
} from "~/features/auth";
import { PortsProvider, PROFILE_KEY, type Profile, parseScenario } from "~/features/shop";
import { crayonButtonClassName } from "~/shared/components/crayon/crayon-button";
import { focusOutline } from "~/shared/components/crayon/focus";
import { Popover, PopoverContent, PopoverTrigger } from "~/shared/components/ui/popover";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { cn } from "~/shared/lib/utils";
import { type AccountView, useAccount, useSessionAccount } from "../use-account";
import { AccountPanelView, Avatar } from "./account-panel";

const HANDLE_CHARS = 14;

/** Shortens a handle to the header's 14 characters. */
export function shortHandle(handle: string): string {
  return handle.length > HANDLE_CHARS ? `${handle.slice(0, HANDLE_CHARS - 1).trimEnd()}…` : handle;
}

/** The fixture merge for local runs: `?merge=failed` makes the guest's points stay behind. */
const fixtureMerge: MergeGuest = async () => {
  if (new URLSearchParams(window.location.search).get("merge") === "failed") {
    throw new Error("guest_token_invalid");
  }
  return { merged: true, points: 120, items: 1 };
};

/** account.mergeGuest is not served yet, so a deployed build keeps the guest's points behind. */
const unservedMerge: MergeGuest = async () => {
  throw new Error("account.mergeGuest is not available");
};

/** Holds the Account_Button's width while the session loads, so the header does not shift. */
export function AccountButtonSkeleton() {
  return (
    <Skeleton
      role="status"
      aria-label="Loading your account"
      className="h-11 w-[100px] shrink-0 rounded-[14px_22px_12px_20px/20px_12px_22px_14px]"
    />
  );
}

function AccountButton({ view }: { view: Exclude<AccountView, { status: "loading" }> }) {
  if (view.status === "guest") {
    return (
      <>
        <LogIn aria-hidden="true" className="size-5" strokeWidth={2.4} />
        Sign in
      </>
    );
  }
  return (
    <>
      <Avatar handle={view.handle} character={view.character} size={36} />
      <span className="hidden max-w-[14ch] truncate text-[15px] font-bold min-[1440px]:inline">
        {shortHandle(view.handle)}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="hidden size-5 min-[700px]:block"
        strokeWidth={2.4}
      />
    </>
  );
}

function Menu({ fixtures, view }: { fixtures: boolean; view: AccountView }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  const settle = useMemo<SignInSettle>(
    () => ({
      mergeGuest: fixtures ? fixtureMerge : unservedMerge,
      refresh: async () => {
        await client.invalidateQueries();
        return client.getQueryData<Profile>(PROFILE_KEY)?.handle ?? null;
      },
      onConflict: () => setOpen(true),
    }),
    [client, fixtures],
  );
  const signIn = useSignIn({ settle });

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    try {
      const { data } = getSupabaseBrowserClient().auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
          void client.invalidateQueries({ queryKey: PROFILE_KEY });
        }
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      unsubscribe = undefined;
    }
    return unsubscribe;
  }, [client]);

  const onSignOut = async () => {
    setSigningOut(true);
    const result = await signOut();
    setSigningOut(false);
    if (!result.ok) {
      toast.error("We could not sign you out. Try again.");
      return;
    }
    setOpen(false);
    await client.invalidateQueries();
    toast.success("Signed out. You are playing as a new guest.");
  };

  if (view.status === "loading") return <AccountButtonSkeleton />;

  const linked = view.status === "linked";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={linked ? `Account, ${view.handle}` : "Sign in"}
        className={cn(
          linked
            ? [
                "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[14px_22px_12px_20px/20px_12px_22px_14px] text-foreground",
                "size-11 min-[700px]:w-16 min-[700px]:px-1 min-[1440px]:w-auto min-[1440px]:gap-1 min-[1440px]:px-1",
                "hover:bg-secondary aria-expanded:bg-secondary",
                focusOutline,
              ]
            : [
                crayonButtonClassName("secondary"),
                "inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 px-2.5 text-xl whitespace-nowrap",
              ],
        )}
      >
        <AccountButton view={view} />
      </PopoverTrigger>
      <PopoverContent
        aria-label="Account"
        align="end"
        sideOffset={8}
        initialFocus={() => panel.current?.querySelector<HTMLElement>("h2") ?? true}
        className={cn(
          "w-[min(calc(100vw-24px),360px)] gap-0 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card p-4 text-base text-card-foreground shadow-[4px_5px_0_var(--color-shadow)] ring-0 min-[700px]:w-80",
          "data-open:zoom-in-100 data-open:slide-in-from-top-1 data-closed:zoom-out-100 motion-reduce:data-open:slide-in-from-top-0",
        )}
      >
        <div ref={panel}>
          <AccountPanelView
            view={view}
            signIn={signIn}
            signingOut={signingOut}
            onSignOut={() => void onSignOut()}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * The Account_Button at the top right and its Account_Panel. Local runs read the shop fixtures,
 * with `?scenario=` picking one, and a fixture merge after a player switch. Other builds read the
 * Supabase session only.
 */
export function AccountMenu({ fixtures }: { fixtures: boolean }) {
  return fixtures ? <FixtureMenu /> : <SessionMenu />;
}

function FixtureMenu() {
  const [scenario] = useState(() =>
    typeof window !== "undefined"
      ? parseScenario(new URLSearchParams(window.location.search).get("scenario"))
      : undefined,
  );
  return (
    <PortsProvider scenario={scenario}>
      <FixtureView />
    </PortsProvider>
  );
}

function FixtureView() {
  return <Menu fixtures view={useAccount()} />;
}

/** Builds without fixtures read only the real Supabase session, never fixture profiles. */
function SessionMenu() {
  return <Menu fixtures={false} view={useSessionAccount()} />;
}
