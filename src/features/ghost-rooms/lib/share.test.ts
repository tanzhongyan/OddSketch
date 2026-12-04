import { describe, expect, it } from "vitest";
import { shareUrl } from "~/shared/components/share/payload";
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

  it("encodes the code so it cannot change the path or reach another origin", () => {
    expect(invitePayload("AB/../x?y#z").url).toBe("/rooms/AB%2F..%2Fx%3Fy%23z");
    const sneaky = shareUrl(invitePayload("//evil.example"), "copy");
    expect(new URL(sneaky).pathname).toBe("/rooms/%2F%2Fevil.example");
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
