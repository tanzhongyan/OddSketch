import type { RoomSettings, UserId } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import type { Theme } from "~/features/daily-dig";
import type { RoomPresence } from "../schemas/messages";
import { startBlocker } from "./start-rules";

function fixtureTheme(id: string, classCount: number): Theme {
  const classes = Array.from({ length: classCount }, (_, i) => `class_${i}`);
  return {
    id,
    prompt: `Prompt for ${id}`,
    classes,
    mood: "spooky",
    difficulty: "medium",
    use: "DG",
  };
}

function makePresence(ready: boolean, joinedAt: number): RoomPresence {
  return {
    handle: "Player",
    character: "ghost",
    lives: 2,
    ready,
    joinedAt,
  };
}

const defaultSettings: RoomSettings = {
  category: { mode: "rotating" },
  startFuseS: 15,
  fuseShrinkS: 1,
  lives: 2,
  regainLifeAt: null,
  maxPoints: null,
  visibility: "public",
  maxPlayers: 8,
};

describe("startBlocker", () => {
  it("one player is need_two", () => {
    const presence: Record<UserId, RoomPresence> = {
      host: makePresence(true, 100),
    };
    const blocker = startBlocker({
      presence,
      hostId: "host",
      settings: defaultSettings,
      themes: [],
    });
    expect(blocker).toBe("need_two");
  });

  it("a non-ready non-host is not_ready", () => {
    const presence: Record<UserId, RoomPresence> = {
      host: makePresence(true, 100),
      player2: makePresence(false, 200),
    };
    const blocker = startBlocker({
      presence,
      hostId: "host",
      settings: defaultSettings,
      themes: [],
    });
    expect(blocker).toBe("not_ready");
  });

  it("host not ready is fine", () => {
    const presence: Record<UserId, RoomPresence> = {
      host: makePresence(false, 100),
      player2: makePresence(true, 200),
    };
    const blocker = startBlocker({
      presence,
      hostId: "host",
      settings: defaultSettings,
      themes: [],
    });
    expect(blocker).toBeNull();
  });

  it("fixed theme with 7 classes at 3 players is theme_too_small and at 2 players is allowed", () => {
    const smallTheme = fixtureTheme("small", 7);
    const settings: RoomSettings = {
      ...defaultSettings,
      category: { mode: "fixed", themeId: "small" },
    };

    const presence3: Record<UserId, RoomPresence> = {
      host: makePresence(true, 100),
      p2: makePresence(true, 200),
      p3: makePresence(true, 300),
    };
    expect(
      startBlocker({
        presence: presence3,
        hostId: "host",
        settings,
        themes: [smallTheme],
      }),
    ).toBe("theme_too_small");

    const presence2: Record<UserId, RoomPresence> = {
      host: makePresence(true, 100),
      p2: makePresence(true, 200),
    };
    expect(
      startBlocker({
        presence: presence2,
        hostId: "host",
        settings,
        themes: [smallTheme],
      }),
    ).toBeNull();
  });

  it("null when ready", () => {
    const theme8 = fixtureTheme("t8", 8);
    const presence: Record<UserId, RoomPresence> = {
      host: makePresence(true, 100),
      p2: makePresence(true, 200),
    };
    expect(
      startBlocker({
        presence,
        hostId: "host",
        settings: defaultSettings,
        themes: [theme8],
      }),
    ).toBeNull();
  });
});
