"use client";

import { useEffect, useReducer } from "react";
import { roomsBaseUrl } from "../realtime/endpoint";
import { initialLobbyState, type LobbyState, lobbyReducer } from "../realtime/lobby-state";
import { openLobbyChannel } from "./browser-channels";

/** The public room cards from the lobby socket, live. `available` is false without a Worker address. */
export function useRoomList(): LobbyState & { available: boolean } {
  const [state, dispatch] = useReducer(lobbyReducer, initialLobbyState);
  useEffect(() => {
    const lobby = openLobbyChannel();
    if (!lobby) return;
    const offMessage = lobby.onMessage((message) => dispatch({ kind: "message", message }));
    const offStatus = lobby.onStatus((status) => dispatch({ kind: "status", status }));
    return () => {
      offMessage();
      offStatus();
      lobby.close();
    };
  }, []);
  return { ...state, available: roomsBaseUrl() !== null };
}
