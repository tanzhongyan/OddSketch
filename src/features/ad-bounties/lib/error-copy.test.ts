import { describe, expect, it } from "vitest";
import { GENERIC_ERROR_COPY, requestErrorCopy } from "./error-copy";
import { PortError, voteErrorKind } from "./requests-port";

describe("voteErrorKind", () => {
  it("finds the vote codes in data.code, data.appCode or the message", () => {
    expect(voteErrorKind({ data: { code: "VOTE_CAP_REACHED" } })).toBe("cap");
    expect(voteErrorKind({ data: { code: "BAD_REQUEST", appCode: "PAIR_NOT_ISSUED" } })).toBe(
      "pair",
    );
    expect(voteErrorKind(new Error("PAIR_NOT_ISSUED"))).toBe("pair");
    expect(voteErrorKind(new PortError("CONFLICT", "x", "vote_cap_reached"))).toBe("cap");
    expect(voteErrorKind(new PortError("CONFLICT", "already voted"))).toBeNull();
    expect(voteErrorKind(null)).toBeNull();
  });
});

describe("requestErrorCopy", () => {
  it("never shows a raw server message", () => {
    const copy = requestErrorCopy(new Error("duplicate key value violates constraint x_pkey"));
    expect(copy).toBe(GENERIC_ERROR_COPY);
  });

  it("maps vote codes, app codes and tRPC codes to player copy", () => {
    expect(requestErrorCopy({ data: { code: "VOTE_CAP_REACHED" } })).toMatch(/all the votes/i);
    expect(requestErrorCopy({ data: { code: "PAIR_NOT_ISSUED" } })).toMatch(/fresh pair/i);
    expect(requestErrorCopy(new PortError("TOO_MANY_REQUESTS", "x"))).toMatch(/slow down/i);
    expect(requestErrorCopy(new PortError("BAD_REQUEST", "x", "moderation_flagged"))).toMatch(
      /could not be accepted/i,
    );
    expect(requestErrorCopy(new PortError("CONFLICT", "x", "request_not_open"))).toMatch(
      /not open/i,
    );
    expect(requestErrorCopy(new PortError("FORBIDDEN", "x", "link_required"))).toMatch(/link/i);
  });
});
