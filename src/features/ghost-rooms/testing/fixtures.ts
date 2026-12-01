import { defaultSettings } from "@repo/shared/contract";
import type { ChatLine, RoomStatus, RoomView } from "../realtime/room-session";
import type { MatchState } from "../schemas/messages";

export type { ChatLine, RoomStatus, RoomView };

/** Fixed, deterministic RoomView for stories. Override any field. */
export function makeRoomView(over?: Partial<RoomView>): RoomView {
  return {
    status: "lobby",
    error: null,
    code: "ABCD",
    selfId: "u1",
    hostId: "u1",
    isHost: true,
    isHolder: false,
    isSpectator: false,
    presence: {},
    settings: defaultSettings(),
    match: null,
    guesses: [],
    lastResult: null,
    end: null,
    credited: null,
    chat: [],
    toasts: [],
    startBlocker: "need_two",
    chatReadyInMs: 0,
    droppedCount: 0,
    ...over,
  };
}

/** Fixed, deterministic MatchState for stories. Override any field. */
export function makeMatchState(over?: Partial<MatchState>): MatchState {
  const settings = defaultSettings();
  return {
    matchId: "match-1",
    settings,
    hostId: "u1",
    order: ["u1", "u2", "u3"],
    players: {
      u1: { id: "u1", lives: 2, points: 0, answers: 0, out: false },
      u2: { id: "u2", lives: 2, points: 0, answers: 0, out: false },
      u3: { id: "u3", lives: 2, points: 0, answers: 0, out: false },
    },
    lap: 0,
    turnNo: 1,
    turnId: "turn-1",
    holderId: "u1",
    theme: {
      id: "theme-animals",
      prompt: "Draw an animal",
      classes: ["cat", "dog", "owl", "bat", "hat", "frog", "bear", "cow"],
    },
    themeSeed: 42,
    tombstones: [],
    phase: "playing",
    ...over,
  };
}
