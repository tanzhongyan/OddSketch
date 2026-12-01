"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  clearAuthReturn,
  clearLinkAttempt,
  type LinkProvider,
  linkProvider,
  type MergeGuest,
  type SignInOutcome,
  settleAuthReturn,
  signInWithProvider,
} from "./client";

const PROVIDER_LABEL: Record<LinkProvider, string> = { google: "Google", discord: "Discord" };

export const SIGN_IN_FAILED = "Sign-in did not finish. Try again.";

/** The toast for a settled sign-in return, or null when the return needs no toast. */
export function signInToast(outcome: SignInOutcome, handle: string | null): string | null {
  const who = `Signed in as ${handle ?? "your player"}.`;
  switch (outcome?.kind) {
    case "linked":
      return `${who} Your guest progress came with you.`;
    case "merged":
      return `${who} Your guest points and items came with you.`;
    case "merge_failed":
      return `${who} Your guest points stayed behind.`;
    case "failed":
      return SIGN_IN_FAILED;
    default:
      return null;
  }
}

/** The one caller that settles a sign-in return: it merges a kept guest and refetches. */
export interface SignInSettle {
  mergeGuest: MergeGuest;
  /** Refetches every query and resolves the signed-in player's handle. */
  refresh: () => Promise<string | null>;
  /** Called when the return is an identity conflict, so the caller can open its panel. */
  onConflict?: (provider: LinkProvider) => void;
}

export interface SignInState {
  pending: LinkProvider | null;
  error: string | null;
  conflict: LinkProvider | null;
  onLink: (provider: LinkProvider) => void;
  onSwitch: () => void;
  onStay: () => void;
}

let settling: Promise<SignInOutcome> | null = null;

/** Settles the return once per page load, whichever component mounts first. */
function settleOnce(mergeGuest: MergeGuest): Promise<SignInOutcome> {
  settling ??= settleAuthReturn(new URL(window.location.href), mergeGuest).finally(clearAuthReturn);
  return settling;
}

/**
 * Sign-in state for one sign-in body. Pass `settle` from the one always-mounted caller, the
 * header account menu, which reads the return, merges a kept guest and shows the toasts.
 */
export function useSignIn(options?: { redirectTo?: string; settle?: SignInSettle }): SignInState {
  const [pending, setPending] = useState<LinkProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<LinkProvider | null>(null);
  const redirectTo = options?.redirectTo;
  const settle = options?.settle;

  useEffect(() => {
    if (!settle) return;
    let live = true;
    void settleOnce(settle.mergeGuest).then(async (outcome) => {
      if (!live || !outcome) return;
      if (outcome.kind === "conflict") {
        setConflict(outcome.provider);
        settle.onConflict?.(outcome.provider);
        return;
      }
      const handle = outcome.kind === "failed" ? null : await settle.refresh();
      const message = signInToast(outcome, handle);
      if (!message) return;
      if (outcome.kind === "failed") toast.error(message);
      else toast.success(message);
    });
    return () => {
      live = false;
    };
  }, [settle]);

  const start = useCallback(
    async (provider: LinkProvider, run: typeof linkProvider) => {
      setPending(provider);
      setError(null);
      const result = await run(provider, redirectTo ? { redirectTo } : undefined);
      if (!result.ok) {
        setPending(null);
        setError(`Could not open ${PROVIDER_LABEL[provider]}. Try again.`);
      }
    },
    [redirectTo],
  );

  const onLink = useCallback(
    (provider: LinkProvider) => void start(provider, linkProvider),
    [start],
  );

  const onSwitch = useCallback(() => {
    if (conflict) void start(conflict, signInWithProvider);
  }, [conflict, start]);

  const onStay = useCallback(() => {
    setConflict(null);
    setError(null);
    clearLinkAttempt();
  }, []);

  return { pending, error, conflict, onLink, onSwitch, onStay };
}
