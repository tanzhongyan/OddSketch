import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { askDue, ratingAskKey, utcDay, VOTE_SESSION_SIZE } from "./ask-rules";

const validDate = fc.date({
  min: new Date("2020-01-01T00:00:00.000Z"),
  max: new Date("2035-12-31T23:59:59.999Z"),
  noInvalidDate: true,
});

describe("ask-rules", () => {
  it("sets VOTE_SESSION_SIZE to 10", () => {
    expect(VOTE_SESSION_SIZE).toBe(10);
  });

  it("formats utcDay as YYYY-MM-DD in UTC", () => {
    expect(utcDay(new Date("2026-12-01T00:00:00.000Z"))).toBe("2026-12-01");
    expect(utcDay(new Date("2026-12-01T23:59:59.999Z"))).toBe("2026-12-01");
    expect(utcDay(new Date("2026-12-02T00:00:00.000Z"))).toBe("2026-12-02");
  });

  it("builds the per-user storage key", () => {
    expect(ratingAskKey("user-123")).toBe("oddsketch-rating-asked:user-123");
  });

  it("is due when never asked or asked on a different UTC day", () => {
    const now = new Date("2026-12-01T14:30:00.000Z");
    expect(askDue(null, now)).toBe(true);
    expect(askDue("2026-11-30", now)).toBe(true);
    expect(askDue("2026-12-01", now)).toBe(false);
    expect(askDue("2026-12-02", now)).toBe(true);
  });

  it("P7: askDue is false for the same UTC day and true for any other", () => {
    fc.assert(
      fc.property(validDate, fc.option(validDate, { nil: null }), (now, prior) => {
        const lastAsked = prior ? utcDay(prior) : null;
        expect(askDue(lastAsked, now)).toBe(lastAsked !== utcDay(now));
      }),
    );
  });
});
