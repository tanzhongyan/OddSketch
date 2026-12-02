"use client";

import type { Session } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getAccessToken, getSupabaseBrowserClient } from "~/features/auth";
import { useTRPC } from "~/trpc/react";

export const STEP_UP_ERROR_MESSAGE = "That code did not work. Try the newest one.";

const RELOAD_GUARD_STORAGE_KEY = "oddsketch.adminGate.reloaded";
const RELOAD_GUARD_TTL_MS = 15_000;
const SUPER_ADMIN_ONLY_PATHS = [
  "/admin/staff",
  "/admin/audit",
  "/admin/payments",
  "/admin/flags",
] as const;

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

/** Pure: true only for Super_Admin-restricted `/admin` paths. */
export function isSuperAdminPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return SUPER_ADMIN_ONLY_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Pure/Storage: prevents repeated auto-reloads on the same `/admin/*` 404 path within 15 s. */
export function canAttemptAdminReload(pathname: string, now = Date.now()): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.sessionStorage.getItem(RELOAD_GUARD_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { pathname?: unknown; at?: unknown };
    if (
      typeof parsed.pathname === "string" &&
      parsed.pathname === pathname &&
      typeof parsed.at === "number" &&
      now - parsed.at < RELOAD_GUARD_TTL_MS
    ) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

/** Records a reload attempt for `pathname` in `sessionStorage`. */
export function markAdminReloadAttempt(pathname: string, now = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(RELOAD_GUARD_STORAGE_KEY, JSON.stringify({ pathname, at: now }));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

/** Clears the `/admin` reload guard once a console shell page loads. */
export function clearAdminReloadAttempt(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(RELOAD_GUARD_STORAGE_KEY);
  } catch {
    // Ignore restricted sessionStorage.
  }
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

  useEffect(() => {
    if (!adminPath) {
      setLinkedReady(false);
      setState({ kind: "idle" });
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
    if (!adminPath || !linkedReady || !whoami.data) return;

    if (whoami.data.step === "ready") {
      if (isSuperAdminPath(pathname) && whoami.data.role !== "super_admin") {
        setState({ kind: "idle" });
        return;
      }
      const targetPath = pathname ?? "";
      if (!canAttemptAdminReload(targetPath)) {
        setState({ kind: "idle" });
        return;
      }
      markAdminReloadAttempt(targetPath);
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

        const unverified = (factorsData.all ?? []).filter(
          (factor) => factor.factor_type === "totp" && factor.status !== "verified",
        );
        for (const factor of unverified) {
          await client.auth.mfa.unenroll({ factorId: factor.id });
          if (cancelled) return;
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
  }, [adminPath, linkedReady, pathname, whoami.data, openAndReload]);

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
      clearAdminReloadAttempt();
      markAdminReloadAttempt(pathname ?? "");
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
  }, [code, pathname, state, openAndReload]);

  return {
    state,
    code,
    setCode: (next: string) => setCode(normalizeTotpCode(next)),
    submitCode,
    retryOpen: () => void openAndReload(),
  };
}
