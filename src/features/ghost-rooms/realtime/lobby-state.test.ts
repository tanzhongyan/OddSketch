import { describe, expect, it } from "vitest";
import { lobbyCards } from "../testing/room-fixtures";
import { initialLobbyState, lobbyReducer } from "./lobby-state";

const [a, b] = lobbyCards;
if (!a || !b) throw new Error("fixtures");

describe("lobbyReducer", () => {
  it("stays unloaded until the card list arrives", () => {
    expect(initialLobbyState.loaded).toBe(false);
    const s = lobbyReducer(initialLobbyState, {
      kind: "message",
      message: { type: "lobby_cards", cards: [] },
    });
    expect(s.loaded).toBe(true);
  });

  it("adds, updates and removes cards", () => {
    let s = lobbyReducer(initialLobbyState, {
      kind: "message",
      message: { type: "lobby_card", card: a },
    });
    s = lobbyReducer(s, { kind: "message", message: { type: "lobby_card", card: b } });
    s = lobbyReducer(s, {
      kind: "message",
      message: { type: "lobby_card", card: { ...a, playerCount: 5 } },
    });
    expect(s.cards.map((c) => c.playerCount)).toEqual([5, b.playerCount]);
    s = lobbyReducer(s, { kind: "message", message: { type: "lobby_remove", code: a.code } });
    expect(s.cards).toEqual([b]);
  });

  it("tracks the channel status and resets to loading on retry", () => {
    const open = lobbyReducer(initialLobbyState, { kind: "status", status: "open" });
    expect(open.status).toBe("open");
    const loaded = lobbyReducer(open, {
      kind: "message",
      message: { type: "lobby_cards", cards: [a] },
    });
    expect(lobbyReducer(loaded, { kind: "reset" })).toEqual(initialLobbyState);
  });
});
