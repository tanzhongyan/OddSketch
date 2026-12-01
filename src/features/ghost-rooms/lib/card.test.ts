import type { RoomSettings } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import type { Theme } from "~/features/daily-dig";
import type { RoomPresence } from "../schemas/messages";
import { buildRoomCard } from "./card";

function fixtureTheme(id: string, prompt: string): Theme {
  return {
    id,
    prompt,
    classes: ["a", "b", "c", "d", "e", "f", "g", "h"],
    mood: "spooky",
    difficulty: "medium",
    use: "DG",
  };
}

const baseSettings: RoomSettings = {
  category: { mode: "rotating" },
  startFuseS: 15,
  fuseShrinkS: 1,
  lives: 2,
  regainLifeAt: null,
  maxPoints: null,
  visibility: "public",
  maxPlayers: 8,
};

describe("buildRoomCard", () => {
  it("rotating shows 'Rotating'", () => {
    const hostPresence: RoomPresence = {
      handle: "GhostMaster",
      character: "ghost",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: {
        settings: baseSettings,
        phase: "lobby",
        matchId: null,
      },
    };

    const card = buildRoomCard({
      code: "ABCD",
      hostPresence,
      playerCount: 3,
      settings: baseSettings,
      themes: [],
    });

    expect(card).toEqual({
      code: "ABCD",
      hostHandle: "GhostMaster",
      players: 3,
      maxPlayers: 8,
      category: "Rotating",
      status: "lobby",
    });
  });

  it("fixed shows the prompt", () => {
    const theme = fixtureTheme("witchy", "What's in the witch's cupboard?");
    const settings: RoomSettings = {
      ...baseSettings,
      category: { mode: "fixed", themeId: "witchy" },
    };
    const hostPresence: RoomPresence = {
      handle: "WitchHost",
      character: "witch",
      lives: 2,
      ready: true,
      joinedAt: 50,
      host: {
        settings,
        phase: "lobby",
        matchId: null,
      },
    };

    const card = buildRoomCard({
      code: "WXYZ",
      hostPresence,
      playerCount: 2,
      settings,
      themes: [theme],
    });

    expect(card.category).toBe("What's in the witch's cupboard?");
  });

  it("playing phase shows status playing", () => {
    const hostPresence: RoomPresence = {
      handle: "ActiveHost",
      character: "ghost",
      lives: 2,
      ready: true,
      joinedAt: 100,
      host: {
        settings: baseSettings,
        phase: "playing",
        matchId: "match-123",
      },
    };

    const card = buildRoomCard({
      code: "PLAY",
      hostPresence,
      playerCount: 4,
      settings: baseSettings,
      themes: [],
    });

    expect(card.status).toBe("playing");
  });
});
