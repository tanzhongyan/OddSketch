import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type CampaignStatus, canAdvance, nextCampaignStatus, STATUS_ORDER } from "./lifecycle";

const endsAt = new Date("2026-12-01T00:00:00Z");
const votingEndsAt = new Date("2026-12-08T00:00:00Z");
const far = new Date("2030-01-01T00:00:00Z");

function campaign(status: CampaignStatus) {
  return { status, endsAt, votingEndsAt };
}

describe("lifecycle", () => {
  it("draft is never advanced by the clock", () => {
    expect(nextCampaignStatus(campaign("draft"), far)).toBeNull();
  });

  it("live before endsAt is null; at endsAt exactly is voting", () => {
    expect(nextCampaignStatus(campaign("live"), new Date(endsAt.getTime() - 1))).toBeNull();
    expect(nextCampaignStatus(campaign("live"), endsAt)).toBe("voting");
  });

  it("voting before votingEndsAt is null; at votingEndsAt exactly is closed", () => {
    expect(nextCampaignStatus(campaign("voting"), new Date(votingEndsAt.getTime() - 1))).toBeNull();
    expect(nextCampaignStatus(campaign("voting"), votingEndsAt)).toBe("closed");
  });

  it("pinned is null", () => {
    expect(nextCampaignStatus(campaign("pinned"), far)).toBeNull();
  });

  it("closed is null (closed is never stored; the pin step ends in pinned)", () => {
    expect(nextCampaignStatus(campaign("closed"), far)).toBeNull();
  });

  it("canAdvance(live, voting) is true and canAdvance(live, closed) is false", () => {
    expect(canAdvance("live", "voting")).toBe(true);
    expect(canAdvance("live", "closed")).toBe(false);
  });

  it("canAdvance(pinned, draft) is false", () => {
    expect(canAdvance("pinned", "draft")).toBe(false);
  });

  // P7: lifecycle only moves forward one step (1.2, 1.5, 1.6, 1.7)
  it("P7: canAdvance is true exactly for the next status in STATUS_ORDER", () => {
    const status = fc.constantFrom(...STATUS_ORDER);
    fc.assert(
      fc.property(status, status, (from, to) => {
        const i = STATUS_ORDER.indexOf(from);
        expect(canAdvance(from, to)).toBe(STATUS_ORDER[i + 1] === to);
      }),
    );
  });

  it("P7: nextCampaignStatus returns one step at a time, only after the relevant end, and never for draft, closed or pinned", () => {
    const date = fc.date({
      min: new Date("2026-01-01T00:00:00Z"),
      max: new Date("2029-01-01T00:00:00Z"),
    });
    fc.assert(
      fc.property(
        fc.constantFrom<CampaignStatus>("draft", "live", "voting", "closed", "pinned"),
        date,
        date,
        date,
        (status, a, b, now) => {
          const ends = new Date(Math.min(a.getTime(), b.getTime()));
          const votingEnd = new Date(Math.max(a.getTime(), b.getTime()));
          const next = nextCampaignStatus({ status, endsAt: ends, votingEndsAt: votingEnd }, now);
          if (status === "draft" || status === "closed" || status === "pinned") {
            expect(next).toBeNull();
            return;
          }
          if (next === null) return;
          expect(canAdvance(status, next)).toBe(true);
          if (status === "live") expect(now.getTime()).toBeGreaterThanOrEqual(ends.getTime());
          if (status === "voting") {
            expect(now.getTime()).toBeGreaterThanOrEqual(votingEnd.getTime());
          }
        },
      ),
    );
  });
});
