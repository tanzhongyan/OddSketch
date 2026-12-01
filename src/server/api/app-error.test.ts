import {
  APP_ERROR_CODES,
  APP_ERROR_TABLE,
  TRPC_HTTP_STATUS,
  type TrpcErrorCode,
} from "@repo/shared/contract";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";
import { describe, expect, it } from "vitest";
import { appCodeOf, appError } from "./app-error";

describe("appError", () => {
  it.each(APP_ERROR_CODES)("%s maps to its tRPC code and HTTP status", (code) => {
    const error = appError(code);
    const trpc = APP_ERROR_TABLE[code].trpc;
    expect(error.code).toBe(trpc);
    expect(getHTTPStatusCodeFromError(error)).toBe(TRPC_HTTP_STATUS[trpc as TrpcErrorCode]);
    expect(appCodeOf(error)).toBe(code);
  });

  it("keeps a given message", () => {
    expect(appError("link_required", "Link your account to do this").message).toBe(
      "Link your account to do this",
    );
  });

  it("appCodeOf is null for an error without an app code", () => {
    expect(appCodeOf(new Error("plain"))).toBeNull();
  });
});
