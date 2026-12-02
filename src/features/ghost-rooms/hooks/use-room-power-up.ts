"use client";

import { type PowerUpContext, type PowerUpId, themeById } from "@repo/shared/contract";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchPeek,
  type HintRow,
  hintRows,
  type PeekFile,
  peekClassOf,
  usePowerUp,
} from "~/features/power-ups";
import { powerUpRejectedMessage, type RoomState, type selectRole } from "../realtime/room-state";
import type { RoomStore } from "../realtime/room-store";

export interface RoomPowerUpView {
  offers: ReturnType<typeof usePowerUp>["offers"];
  loading: boolean;
  isLinked: boolean;
  usesLeftToday: number;
  used: boolean;
  pick: (id: PowerUpId) => void;
  dialogProps: ReturnType<typeof usePowerUp>["dialogProps"];
  activePanel: "peek" | "hint" | null;
  peekClass: string | null;
  peekStatus: "loading" | "ready" | "error";
  peekFile: PeekFile | null;
  hintList: HintRow[];
  retryPeek: () => void;
  closePanel: () => void;
  rejectedAlert: string | null;
  burntNotice: string | null;
}

const BURNT_MESSAGE = "The fuse burnt out first.";

/**
 * Wires the Holder's turn power-ups to `usePowerUp`, `RedeemDialog` (`placement="sheet"`),
 * the Room_DO `power_up` message and the effect panels. Never runs for watchers or Spectators.
 */
export function useRoomPowerUp({
  code,
  state,
  role,
  store,
}: {
  code: string;
  state: RoomState;
  role: ReturnType<typeof selectRole>;
  store: RoomStore | null;
}): RoomPowerUpView {
  const turn = state.turn;
  const turnId = turn?.turnId ?? "none";
  const isLinked = role.me?.linked === true;

  const context = useMemo<PowerUpContext>(
    () => ({ mode: "room", roomCode: code, turnId }),
    [code, turnId],
  );

  const onOpen = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 700) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, []);

  const onApplied = useCallback(
    (event: { result: { proof: string | null } }) => {
      if (event.result.proof) store?.sendPowerUp(event.result.proof);
    },
    [store],
  );

  const powerUp = usePowerUp({ context, onOpen, onApplied });
  const { dismiss } = powerUp;

  // Close the dialog with "The fuse burnt out first." if the turn ends while open (R18.14).
  const [burntNotice, setBurntNotice] = useState<string | null>(null);
  const dialogOpenRef = useRef(false);
  dialogOpenRef.current = powerUp.selected !== null;
  const prevTurnIdRef = useRef<string | null>(turn?.turnId ?? null);

  useEffect(() => {
    const turnEnded = turn?.endedAt !== null && turn?.endedAt !== undefined;
    const turnChanged =
      prevTurnIdRef.current !== null && prevTurnIdRef.current !== (turn?.turnId ?? null);
    prevTurnIdRef.current = turn?.turnId ?? null;

    if (turnChanged) {
      setBurntNotice(null);
    }
    if ((turnEnded || state.phase !== "playing" || !role.isHolder) && dialogOpenRef.current) {
      dismiss();
      if (turnEnded || state.phase !== "playing") {
        setBurntNotice(BURNT_MESSAGE);
      }
    }
  }, [turn?.endedAt, turn?.turnId, state.phase, role.isHolder, dismiss]);

  // Effect panel for the Holder only, closed by the player or when the turn ends.
  const [closedTurnId, setClosedTurnId] = useState<string | null>(null);
  const [peekAttempt, setPeekAttempt] = useState(0);
  const [peekState, setPeekState] = useState<{
    status: "loading" | "ready" | "error";
    file: PeekFile | null;
  }>({ status: "loading", file: null });

  const activePowerUp = role.isHolder ? (turn?.activePowerUp ?? null) : null;
  const activePanel: "peek" | "hint" | null =
    activePowerUp &&
    (activePowerUp === "peek" || activePowerUp === "hint") &&
    closedTurnId !== turn?.turnId
      ? activePowerUp
      : null;

  const fullTheme = useMemo(() => (turn ? themeById(turn.themeId) : undefined), [turn]);
  const tombstones = useMemo(() => new Set(state.tombstones), [state.tombstones]);
  const peekClass = useMemo(
    () => (fullTheme ? peekClassOf(fullTheme.classes, tombstones) : null),
    [fullTheme, tombstones],
  );
  const hintList = useMemo(
    () => (fullTheme ? hintRows(fullTheme.classes, tombstones) : []),
    [fullTheme, tombstones],
  );

  useEffect(() => {
    if (activePanel !== "peek" || !peekClass || peekAttempt < 0) return;
    let live = true;
    setPeekState({ status: "loading", file: null });
    void fetchPeek(peekClass).then(
      (file) => {
        if (live) setPeekState({ status: "ready", file });
      },
      () => {
        if (live) setPeekState({ status: "error", file: null });
      },
    );
    return () => {
      live = false;
    };
  }, [activePanel, peekClass, peekAttempt]);

  const retryPeek = useCallback(() => setPeekAttempt((n) => n + 1), []);
  const closePanel = useCallback(() => setClosedTurnId(turn?.turnId ?? null), [turn?.turnId]);

  const rejectedAlert =
    turn?.holderId === state.selfId &&
    state.powerUpRejected &&
    state.powerUpRejected.turnId === turn.turnId
      ? powerUpRejectedMessage(state.powerUpRejected.refunded)
      : null;

  return {
    offers: powerUp.offers,
    loading: isLinked && powerUp.loading,
    isLinked,
    usesLeftToday: powerUp.usesLeftToday,
    used: turn?.powerUpUsed === true,
    pick: powerUp.pick,
    dialogProps: powerUp.dialogProps,
    activePanel,
    peekClass,
    peekStatus: peekState.status,
    peekFile: peekState.file,
    hintList,
    retryPeek,
    closePanel,
    rejectedAlert,
    burntNotice,
  };
}
