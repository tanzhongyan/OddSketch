"use client";

import type { Session } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getAccessToken, getSupabaseBrowserClient } from "~/features/auth";
import { useTRPC } from "~/trpc/react";

export const STEP_UP_ERROR_MESSAGE = "That code did not work. Try the newest one.";

export type AdminGateState =
  | { kind: "idle" }
  | {
      kind: "enrol";
      factorId: string;
      qrCode: string;
      secret: string;
      verifying: boolean;
      error: string | null;
    }
  | {
      kind: "challenge";
      factorId: string;
      verifying: boolean;
      error: string | null;
    }
  | { kind: "opening"; error: string | null };

/** Pure: true only for `/admin` and nested `/admin/...` paths. */
export function isAdminPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

/** Pure: true when the Supabase session belongs to a linked (non-anonymous) user. */
export function isLinkedSession(session: Session | null | undefined): boolean {
  if (!session?.access_token || !session.user) return false;
  return session.user.is_anonymous !== true;
}

/** Pure: strips non-digits and caps a TOTP code to 6 characters. */
export function normalizeTotpCode(value: string): string {
  return value.replace(/\D/g, "").slice(0, 6);
}

/** Pure: normalizes a Supabase `totp.qr_code` (data URI or inline SVG) into a safe image `src`. */
export function toQrDataUri(qrCode: string): string {
  const trimmed = qrCode.trim();
  if (trimmed.startsWith("data:image/svg+xml")) {
    return trimmed;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(trimmed)}`;
}

async function openAdminSession(token: string): Promise<boolean> {
  const response = await fetch("/api/admin/session", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    credentials: "same-origin",
  });
  return response.ok;
}

/**
 * Probes `admin.whoami` only on `/admin` URLs with a linked Supabase session.
 * Stays `idle` for guests, signed-out visitors, non-admins, and non-admin paths.
 */
export function useAdminGate() {
  const pathname = usePathname();
  const trpc = useTRPC();
  const adminPath = isAdminPath(pathname);

  const [linkedReady, setLinkedReady] = useState(false);
  const [state, setState] = useState<AdminGateState>({ kind: "idle" });
  const [code, setCode] = useState("");
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!adminPath) {
      setLinkedReady(false);
      setState({ kind: "idle" });
      initializedRef.current = false;
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const client = getSupabaseBrowserClient();
        const { data } = await client.auth.getSession();
        if (!cancelled) {
          setLinkedReady(isLinkedSession(data.session));
        }
      } catch {
        if (!cancelled) {
          setLinkedReady(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [adminPath]);

  const whoami = useQuery(
    trpc.admin.whoami.queryOptions(undefined, {
      enabled: adminPath && linkedReady,
      retry: false,
      staleTime: 0,
    }),
  );

  const openAndReload = useCallback(async (explicitToken?: string | null) => {
    setState({ kind: "opening", error: null });
    const token = explicitToken ?? (await getAccessToken());
    if (!token) {
      setState({ kind: "idle" });
      return;
    }
    try {
      const ok = await openAdminSession(token);
      if (ok && typeof window !== "undefined") {
        window.location.reload();
        return;
      }
      setState({ kind: "idle" });
    } catch {
      setState({ kind: "opening", error: "Could not open the console. Try again." });
    }
  }, []);

  useEffect(() => {
    if (!adminPath || !linkedReady || !whoami.data || initializedRef.current) return;
    initializedRef.current = true;

    if (whoami.data.step === "ready") {
      void openAndReload();
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const client = getSupabaseBrowserClient();
        const { data: factorsData, error: factorsError } = await client.auth.mfa.listFactors();
        if (cancelled) return;
        if (factorsError) {
          setState({ kind: "idle" });
          return;
        }
        const verifiedFactor = factorsData.totp.find((factor) => factor.status === "verified");
        if (verifiedFactor) {
          setState({
            kind: "challenge",
            factorId: verifiedFactor.id,
            verifying: false,
            error: null,
          });
          return;
        }

        const enrolled = await client.auth.mfa.enroll({
          factorType: "totp",
          friendlyName: "OddSketch Admin",
        });
        if (cancelled) return;
        if (enrolled.error || !enrolled.data?.totp) {
          setState({ kind: "idle" });
          return;
        }
        setState({
          kind: "enrol",
          factorId: enrolled.data.id,
          qrCode: enrolled.data.totp.qr_code,
          secret: enrolled.data.totp.secret,
          verifying: false,
          error: null,
        });
      } catch {
        if (!cancelled) setState({ kind: "idle" });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [adminPath, linkedReady, whoami.data, openAndReload]);

  const submitCode = useCallback(async (): Promise<boolean> => {
    if (state.kind !== "enrol" && state.kind !== "challenge") return false;
    const digits = normalizeTotpCode(code);
    if (digits.length !== 6) {
      setState((prev) =>
        prev.kind === "enrol" || prev.kind === "challenge"
          ? { ...prev, verifying: false, error: STEP_UP_ERROR_MESSAGE }
          : prev,
      );
      return false;
    }

    const factorId = state.factorId;
    setState((prev) =>
      prev.kind === "enrol" || prev.kind === "challenge"
        ? { ...prev, verifying: true, error: null }
        : prev,
    );

    try {
      const client = getSupabaseBrowserClient();
      const challenged = await client.auth.mfa.challenge({ factorId });
      if (challenged.error || !challenged.data) {
        setState((prev) =>
          prev.kind === "enrol" || prev.kind === "challenge"
            ? { ...prev, verifying: false, error: STEP_UP_ERROR_MESSAGE }
            : prev,
        );
        return false;
      }

      const verified = await client.auth.mfa.verify({
        factorId,
        challengeId: challenged.data.id,
        code: digits,
      });
      if (verified.error) {
        setState((prev) =>
          prev.kind === "enrol" || prev.kind === "challenge"
            ? { ...prev, verifying: false, error: STEP_UP_ERROR_MESSAGE }
            : prev,
        );
        return false;
      }

      const refreshed = await client.auth.refreshSession();
      const accessToken =
        refreshed.data.session?.access_token ??
        (await client.auth.getSession()).data.session?.access_token;
      await openAndReload(accessToken);
      return true;
    } catch {
      setState((prev) =>
        prev.kind === "enrol" || prev.kind === "challenge"
          ? { ...prev, verifying: false, error: STEP_UP_ERROR_MESSAGE }
          : prev,
      );
      return false;
    }
  }, [code, state, openAndReload]);

  return {
    state,
    code,
    setCode: (next: string) => setCode(normalizeTotpCode(next)),
    submitCode,
    retryOpen: () => void openAndReload(),
  };
}
