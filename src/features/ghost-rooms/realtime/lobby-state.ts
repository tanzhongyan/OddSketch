import type { ChannelStatus, LobbyCard, LobbyMessage } from "@repo/shared/contract";

export interface LobbyState {
  status: ChannelStatus;
  /** False until the first `lobby_cards`, so a screen can tell loading from empty. */
  loaded: boolean;
  cards: LobbyCard[];
}

export type LobbyEvent =
  | { kind: "reset" }
  | { kind: "status"; status: ChannelStatus }
  | { kind: "message"; message: LobbyMessage };

export const initialLobbyState: LobbyState = { status: "connecting", loaded: false, cards: [] };

/** Folds lobby messages into the room list. Pure. */
export function lobbyReducer(state: LobbyState, event: LobbyEvent): LobbyState {
  if (event.kind === "reset") return initialLobbyState;
  if (event.kind === "status") return { ...state, status: event.status };
  const { message } = event;
  switch (message.type) {
    case "hello":
      return state;
    case "lobby_cards":
      return { ...state, loaded: true, cards: message.cards };
    case "lobby_card": {
      const exists = state.cards.some((c) => c.code === message.card.code);
      return {
        ...state,
        cards: exists
          ? state.cards.map((c) => (c.code === message.card.code ? message.card : c))
          : [...state.cards, message.card],
      };
    }
    case "lobby_remove":
      return { ...state, cards: state.cards.filter((c) => c.code !== message.code) };
  }
}
