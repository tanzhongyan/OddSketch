import { describe, expect, it } from "vitest";
import { isNavItemActive, visibleNavGroups } from "./components/admin-nav";
import { isValidReason } from "./components/reason-field";
import { summarizeOverview } from "./screens/overview/overview-view";

describe("admin shell and overview view-models", () => {
  it("hides Owner nav group from staff and matches active paths", () => {
    const staffGroups = visibleNavGroups("staff");
    expect(staffGroups.some((g) => g.key === "owner")).toBe(false);
    expect(staffGroups.some((g) => g.key === "play")).toBe(true);
    expect(isNavItemActive({ label: "Overview", href: "/admin", exact: true }, "/admin")).toBe(
      true,
    );
    expect(
      isNavItemActive({ label: "Overview", href: "/admin", exact: true }, "/admin/daily"),
    ).toBe(false);

    const contentGroup = staffGroups.find((g) => g.key === "content");
    const requestsItem = contentGroup?.items.find((i) => i.href === "/admin/requests");
    expect(requestsItem).toBeDefined();
    if (requestsItem) {
      expect(isNavItemActive(requestsItem, "/admin/requests/new")).toBe(true);
      expect(isNavItemActive(requestsItem, "/admin/requests/req-1")).toBe(true);
      expect(isNavItemActive(requestsItem, "/admin/requests/queue")).toBe(false);
    }

    const moneyGroup = staffGroups.find((g) => g.key === "money");
    const shopItem = moneyGroup?.items.find((i) => i.href === "/admin/shop");
    expect(shopItem).toBeDefined();
    if (shopItem) {
      expect(isNavItemActive(shopItem, "/admin/shop/new")).toBe(true);
      expect(isNavItemActive(shopItem, "/admin/shop/gold-spade")).toBe(true);
      expect(isNavItemActive(shopItem, "/admin/shop/power-ups")).toBe(false);
    }
  });

  it("validates audit reason lengths between 10 and 200 trimmed chars", () => {
    expect(isValidReason("short")).toBe(false);
    expect(isValidReason("   short   ")).toBe(false);
    expect(isValidReason("Valid audit reason text")).toBe(true);
    expect(isValidReason("x".repeat(201))).toBe(false);
  });

  it("summarizes overview series and preserves null when no data exists", () => {
    expect(summarizeOverview([])).toEqual({
      dailyDiggers: null,
      firstTimePlayers: null,
      activationRate: null,
      shareRate: null,
      roomMatchesFinished: null,
      requestVotesCast: null,
    });
    expect(
      summarizeOverview([
        {
          date: "2026-11-20",
          dailyDiggers: 40,
          firstTimePlayers: 10,
          activationRate: 0.6,
          shareRate: 0.2,
          roomMatchesFinished: 4,
          requestVotesCast: 50,
        },
        {
          date: "2026-11-19",
          dailyDiggers: 20,
          firstTimePlayers: null,
          activationRate: 0.4,
          shareRate: null,
          roomMatchesFinished: 6,
          requestVotesCast: 30,
        },
      ]),
    ).toEqual({
      dailyDiggers: 60,
      firstTimePlayers: 10,
      activationRate: 0.5,
      shareRate: 0.2,
      roomMatchesFinished: 10,
      requestVotesCast: 80,
    });
  });
});
