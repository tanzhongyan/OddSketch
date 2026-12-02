"use client";

import { useCallback, useEffect, useReducer, useState } from "react";
import { roomsBaseUrl } from "../realtime/endpoint";
import { initialLobbyState, type LobbyState, lobbyReducer } from "../realtime/lobby-state";
import { openLobbyChannel } from "./browser-channels";

/** The public room cards from the lobby socket, live. `available` is false without a Worker address. */
export function useRoomList(): LobbyState & { available: boolean; retry(): void } {
  const [state, dispatch] = useReducer(lobbyReducer, initialLobbyState);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    dispatch({ kind: "reset" });
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (attempt < 0) return;
    const lobby = openLobbyChannel();
    if (!lobby) return;
    const offMessage = lobby.onMessage((message) => dispatch({ kind: "message", message }));
    const offStatus = lobby.onStatus((status) => dispatch({ kind: "status", status }));
    return () => {
      offMessage();
      offStatus();
      lobby.close();
    };
  }, [attempt]);

  return { ...state, available: roomsBaseUrl() !== null, retry };
}
