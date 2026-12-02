import { routeFixtures } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { buildFeedbackListInput, canOpenFeedbackSender } from "./feedback-view";

describe("admin feedback helpers", () => {
  it("builds filtered feedback query inputs omitting unset filters", () => {
    expect(
      buildFeedbackListInput({
        from: "2026-11-01",
        to: "2026-11-20",
        kind: "all",
        pageFilter: "",
        handled: "all",
        search: "  ",
      }),
    ).toEqual({ from: "2026-11-01", to: "2026-11-20" });

    expect(
      buildFeedbackListInput({
        from: "2026-11-01",
        to: "2026-11-20",
        kind: "bug",
        pageFilter: "/daily",
        handled: "unhandled",
        search: "canvas",
      }),
    ).toEqual({
      from: "2026-11-01",
      to: "2026-11-20",
      kind: "bug",
      page: "/daily",
      handled: false,
      q: "canvas",
    });
  });

  it("checks whether sender ownerId is a valid UUID linkable to Users", () => {
    const row = routeFixtures["admin.feedback.list"].items[0];
    if (!row) throw new Error("Expected feedback fixture");
    expect(canOpenFeedbackSender(row)).toBe(true);
    expect(canOpenFeedbackSender({ ...row, ownerId: "anon-not-uuid" })).toBe(false);
  });
});
