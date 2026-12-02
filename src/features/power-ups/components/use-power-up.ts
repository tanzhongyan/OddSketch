"use client";

import type {
  AppErrorCode,
  PowerUpContext,
  PowerUpId,
  PowerUpOffer,
  PowerUpsUseOutput,
} from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import type { RedeemDialogProps } from "~/shared/components/crayon/redeem-dialog";
import { useTRPC } from "~/trpc/react";
import { costOf, roundMsAfter } from "../effects";

const POWER_UP_ERROR_MESSAGES: Partial<Record<AppErrorCode, string>> = {
  insufficient_points: "Not enough points to redeem that.",
  link_required: "Link your account to use power-ups.",
  power_up_not_allowed: "That power-up is not available right now.",
  power_up_limit: "You already used a power-up here.",
  power_up_daily_limit: "No power-ups left today.",
  round_closed: "That round has already closed.",
};

/** Extracts a contract app error code from a tRPC client error, if present. */
export function powerUpAppCodeOf(error: unknown): AppErrorCode | null {
  if (!error || typeof error !== "object") return null;
  const data = (error as { data?: { appCode?: unknown } }).data;
  return typeof data?.appCode === "string" ? (data.appCode as AppErrorCode) : null;
}

/**
 * Plain message shown inside the RedeemDialog when `powerups.use` fails.
 * @public
 */
export function powerUpErrorMessage(error: unknown): string {
  const code = powerUpAppCodeOf(error);
  return (code && POWER_UP_ERROR_MESSAGES[code]) ?? "Could not redeem that power-up. Try again.";
}

export interface PowerUpAppliedEvent {
  powerUpId: PowerUpId;
  roundMs: number;
  result: PowerUpsUseOutput;
  message: string;
}

export interface UsePowerUpOptions {
  context: PowerUpContext;
  onOpen?: (offer: PowerUpOffer) => void;
  onCancel?: () => void;
  onApplied?: (event: PowerUpAppliedEvent) => void;
}

/**
 * Builds settlement callbacks for `powerups.use` that guard UI updates and `onApplied`
 * against `dismiss()` (or opening another dialog) while a mutation is in flight.
 */
export function createRedeemCallbacks(deps: {
  offer: PowerUpOffer;
  idempotencyKey: string;
  isCurrent: (idempotencyKey: string) => boolean;
  invalidateList: () => void;
  dismiss: () => void;
  onApplied?: (event: PowerUpAppliedEvent) => void;
  setError: (message: string) => void;
}) {
  return {
    onSuccess: (result: PowerUpsUseOutput) => {
      deps.invalidateList();
      if (!deps.isCurrent(deps.idempotencyKey)) return;
      deps.dismiss();
      deps.onApplied?.({
        powerUpId: deps.offer.id,
        roundMs: roundMsAfter(deps.offer.id),
        result,
        message: `Redeemed ${deps.offer.name}`,
      });
    },
    onError: (err: unknown) => {
      if (powerUpAppCodeOf(err) !== null) {
        deps.invalidateList();
      }
      if (!deps.isCurrent(deps.idempotencyKey)) return;
      deps.setError(powerUpErrorMessage(err));
    },
  };
}

/**
 * Manages the `RedeemDialog` lifecycle for redeeming a power-up in Daily or Rooms.
 * Creates one idempotency key per open dialog and reuses it across retries.
 * @public
 */
export function usePowerUp({ context, onOpen, onCancel, onApplied }: UsePowerUpOptions) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const listQuery = useQuery(trpc.powerups.list.queryOptions());
  const useMut = useMutation(trpc.powerups.use.mutationOptions());

  const [selected, setSelected] = useState<PowerUpOffer | null>(null);
  const [displayOffer, setDisplayOffer] = useState<PowerUpOffer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const offers = useMemo(
    () => (listQuery.data?.powerUps ?? []).filter((offer) => offer.modes.includes(context.mode)),
    [listQuery.data?.powerUps, context.mode],
  );

  const balance = listQuery.data?.balance ?? 0;
  const usesLeftToday = listQuery.data?.usesLeftToday ?? 0;

  const pick = useCallback(
    (powerUpId: PowerUpId) => {
      const offer = offers.find((entry) => entry.id === powerUpId);
      if (!offer) return;
      idempotencyKeyRef.current = crypto.randomUUID();
      setError(null);
      setSelected(offer);
      setDisplayOffer(offer);
      onOpen?.(offer);
    },
    [offers, onOpen],
  );

  const dismiss = useCallback(() => {
    idempotencyKeyRef.current = null;
    setError(null);
    setSelected(null);
  }, []);

  const cancel = useCallback(() => {
    dismiss();
    onCancel?.();
  }, [dismiss, onCancel]);

  const redeem = useCallback(() => {
    if (!selected || useMut.isPending) return;
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    const offer = selected;
    const idempotencyKey = idempotencyKeyRef.current;
    setError(null);

    useMut.mutate(
      {
        powerUpId: offer.id,
        context,
        idempotencyKey,
      },
      createRedeemCallbacks({
        offer,
        idempotencyKey,
        isCurrent: (key) => idempotencyKeyRef.current === key,
        invalidateList: () => {
          void queryClient.invalidateQueries({ queryKey: trpc.powerups.list.queryKey() });
        },
        dismiss,
        onApplied,
        setError,
      }),
    );
  }, [selected, useMut, context, dismiss, queryClient, trpc.powerups.list, onApplied]);

  const shownOffer = selected ?? displayOffer;
  const dialogProps: RedeemDialogProps = {
    open: selected !== null,
    reward: shownOffer?.name ?? "",
    detail: shownOffer?.effect ?? "",
    cost: shownOffer ? costOf(shownOffer) : { kind: "points", price: 0 },
    balance,
    status: useMut.isPending ? "pending" : error ? "error" : "idle",
    error: error ?? undefined,
    placement: context.mode === "room" ? "sheet" : "center",
    onRedeem: redeem,
    onCancel: cancel,
  };

  return {
    offers,
    balance,
    usesLeftToday,
    loading: listQuery.isPending,
    selected,
    pick,
    cancel,
    dismiss,
    redeem,
    dialogProps,
  };
}
