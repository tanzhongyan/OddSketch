import { describe, expect, it } from "vitest";
import { fixtureStandings, standingAda, standingBix } from "../testing/room-fixtures";
import { invitePayload, resultPayload } from "./share";

const end = { standings: fixtureStandings };
const image = async () => null;

describe("invitePayload", () => {
  it("invites to the room by code with no picture", () => {
    const payload = invitePayload("ABCD");
    expect(payload.text).toBe("Join my OddSketch room ABCD");
    expect(payload.url).toBe("/rooms/ABCD");
    expect(payload.image).toBeUndefined();
    expect(payload.utm).toEqual({ campaign: "room_invite" });
  });
});

describe("resultPayload", () => {
  it("says I won for first place", () => {
    const payload = resultPayload(end, standingAda.playerId, image);
    expect(payload?.text).toBe("I won in OddSketch Ghost Rooms");
    expect(payload?.url).toBe("/rooms");
    expect(payload?.image).toBe(image);
    expect(payload?.utm).toEqual({ campaign: "room_result" });
  });

  it("says I came #k for any other place", () => {
    expect(resultPayload(end, standingBix.playerId, image)?.text).toBe(
      "I came #2 in OddSketch Ghost Rooms",
    );
  });

  it("is null for a viewer who is not in the standings", () => {
    expect(resultPayload(end, "someone-else", image)).toBeNull();
    expect(resultPayload(end, null, image)).toBeNull();
  });
});
