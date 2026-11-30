import { describe, expect, it } from "vitest";
import { errorCode, isLinkRequired, LINK_REQUIRED_MESSAGE, PortError } from "./requests-port";

describe("port errors", () => {
  it("reads the tRPC code from any error with data.code", () => {
    expect(errorCode(new PortError("CONFLICT", "x"))).toBe("CONFLICT");
    expect(errorCode(new Error("plain"))).toBeUndefined();
    expect(errorCode(null)).toBeUndefined();
    expect(errorCode({ data: { code: 5 } })).toBeUndefined();
  });

  it("detects the guest refusal by code and message", () => {
    expect(isLinkRequired(new PortError("FORBIDDEN", LINK_REQUIRED_MESSAGE))).toBe(true);
    expect(isLinkRequired(new PortError("FORBIDDEN", "Voting is not open"))).toBe(false);
    expect(isLinkRequired(new PortError("CONFLICT", LINK_REQUIRED_MESSAGE))).toBe(false);
  });
});
