"use client";

import { useQuery } from "@tanstack/react-query";
import { createElement, type ReactNode, useCallback, useEffect, useState } from "react";
import { useTRPC } from "~/trpc/react";
import { type LinkProvider, linkProvider } from "./client";
import { EmailSignIn } from "./email-sign-in";
import { logInAndSwitch, registerSettle, type SignInSettle, settleOnce } from "./switch-store";

const PROVIDER_LABEL: Record<LinkProvider, string> = { google: "Google" };

export interface SignInState {
  pending: LinkProvider | null;
  error: string | null;
  /** The email sign-in under the Google button, or null while `password_login` is off. */
  belowProviders?: ReactNode;
  onLink: (provider: LinkProvider) => void;
}

/**
 * Sign-in state for one sign-in body. Pass `settle` from the one always-mounted caller, the
 * header account menu, which reads the return, runs the player switch and shows the toasts.
 * shortcut: the settle is registered during render, not in an effect; upgrade to a context if a
 * page without the header needs it.
 */
export function useSignIn(options?: { redirectTo?: string; settle?: SignInSettle }): SignInState {
  const [pending, setPending] = useState<LinkProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const redirectTo = options?.redirectTo;
  const settle = options?.settle;
  if (settle) registerSettle(settle);

  useEffect(() => {
    if (settle) void settleOnce();
  }, [settle]);

  const onLink = useCallback(
    (provider: LinkProvider) => {
      setPending(provider);
      setError(null);
      void linkProvider(provider, redirectTo ? { redirectTo } : undefined).then((result) => {
        if (result.ok) return;
        setPending(null);
        setError(`Could not open ${PROVIDER_LABEL[provider]}. Try again.`);
      });
    },
    [redirectTo],
  );

  const trpc = useTRPC();
  const flags = useQuery(trpc.flags.get.queryOptions());
  const belowProviders: ReactNode =
    flags.data?.password_login === true
      ? createElement(EmailSignIn, { logIn: logInAndSwitch })
      : null;

  return { pending, error, onLink, belowProviders };
}
