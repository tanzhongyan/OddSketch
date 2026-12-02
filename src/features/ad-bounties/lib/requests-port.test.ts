import { describe, expect, it } from "vitest";
import { castFailure, isHandledCastError, PortError, visibleDuelError } from "./requests-port";

describe("requests-port duel error helpers", () => {
  it("treats plain CONFLICT cast errors as handled next-pair advances", () => {
    const err = new PortError("CONFLICT", "already voted");
    expect(isHandledCastError(err)).toBe(true);
    expect(visibleDuelError(null, err)).toBeNull();
  });

  it("does not suppress CONFLICT errors with appCode request_not_open", () => {
    const err = new PortError("CONFLICT", "Voting is closed", "request_not_open");
    expect(isHandledCastError(err)).toBe(false);
    expect(visibleDuelError(null, err)).toBe(err);
  });

  it("does not treat the vote cap or an unissued pair as a duplicate vote", () => {
    const cap = new PortError("CONFLICT", "cap", "vote_cap_reached");
    const pair = new PortError("CONFLICT", "pair", "pair_not_issued");
    expect(isHandledCastError(cap)).toBe(false);
    expect(isHandledCastError(pair)).toBe(false);
  });

  it("surfaces FORBIDDEN and generic network errors", () => {
    const forbidden = new PortError("FORBIDDEN", "Sign in to vote");
    const network = new Error("network down");
    expect(isHandledCastError(forbidden)).toBe(false);
    expect(visibleDuelError(null, forbidden)).toBe(forbidden);
    expect(isHandledCastError(network)).toBe(false);
    expect(visibleDuelError(null, network)).toBe(network);
  });

  it("prioritizes query errors over cast errors", () => {
    const queryErr = new Error("query failed");
    const castErr = new PortError("CONFLICT", "already voted");
    expect(visibleDuelError(queryErr, castErr)).toBe(queryErr);
  });
});

describe("castFailure", () => {
  it("sorts a failed vote into what the duel screen does next", () => {
    expect(castFailure(new PortError("CONFLICT", "x"))).toBe("duplicate");
    expect(castFailure(new PortError("CONFLICT", "x", "vote_cap_reached"))).toBe("cap");
    expect(castFailure(new PortError("CONFLICT", "x", "pair_not_issued"))).toBe("pair");
    expect(castFailure({ data: { code: "PAIR_NOT_ISSUED" } })).toBe("pair");
    expect(castFailure(new PortError("CONFLICT", "x", "request_not_open"))).toBe("error");
    expect(castFailure(new Error("network down"))).toBe("error");
  });
});
