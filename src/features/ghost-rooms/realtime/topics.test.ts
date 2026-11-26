import { describe, expect, it } from "vitest";
import { LOBBY_TOPIC, roomChannelOptions, roomTopic } from "./topics";

describe("realtime topics", () => {
  it("roomTopic matches the RLS pattern", () => {
    expect(roomTopic("ABCD")).toMatch(/^room:[A-Z]{4}$/);
  });

  it("the lobby topic is lobby", () => {
    expect(LOBBY_TOPIC).toBe("lobby");
  });

  it("roomChannelOptions is private with presence key = selfId", () => {
    expect(roomChannelOptions("u1").config).toEqual({
      private: true,
      presence: { key: "u1" },
      broadcast: { self: false },
    });
  });
});
