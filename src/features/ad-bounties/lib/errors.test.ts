import { describe, expect, it } from "vitest";
import {
  appErrorCode,
  errorCode,
  isLinkRequired,
  isRequestNotOpen,
  LINK_REQUIRED_MESSAGE,
  PortError,
} from "./requests-port";

describe("port errors", () => {
  it("reads the tRPC code and app code from any error with data", () => {
    expect(errorCode(new PortError("CONFLICT", "x"))).toBe("CONFLICT");
    expect(appErrorCode(new PortError("CONFLICT", "x", "request_not_open"))).toBe(
      "request_not_open",
    );
    expect(appErrorCode(new PortError("CONFLICT", "x"))).toBeUndefined();
    expect(errorCode(new Error("plain"))).toBeUndefined();
    expect(errorCode(null)).toBeUndefined();
    expect(errorCode({ data: { code: 5 } })).toBeUndefined();
  });

  it("detects the guest refusal by appCode or legacy code and message", () => {
    expect(isLinkRequired(new PortError("FORBIDDEN", "Sign in", "link_required"))).toBe(true);
    expect(isLinkRequired(new PortError("FORBIDDEN", LINK_REQUIRED_MESSAGE))).toBe(true);
    expect(isLinkRequired(new PortError("FORBIDDEN", "Voting is not open"))).toBe(false);
    expect(isLinkRequired(new PortError("CONFLICT", LINK_REQUIRED_MESSAGE))).toBe(false);
  });

  it("detects request_not_open by appCode", () => {
    expect(isRequestNotOpen(new PortError("CONFLICT", "Closed", "request_not_open"))).toBe(true);
    expect(isRequestNotOpen(new PortError("CONFLICT", "Already voted"))).toBe(false);
  });
});
