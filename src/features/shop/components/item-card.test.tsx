import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Cosmetic } from "../ports";
import type { ItemState } from "../view-model";
import { ItemCard } from "./item-card";

const item: Cosmetic = {
  id: "big-spoon",
  kind: "tool",
  name: "Big Spoon",
  description: "Scoops soil like ice cream.",
  image: "/cosmetics/big-spoon.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
};
const html = (
  state: ItemState,
  over: Partial<Cosmetic> = {},
  { selected = false, balance = 520, tryOn = true } = {},
) =>
  renderToStaticMarkup(
    <ItemCard
      item={{ ...item, ...over }}
      state={state}
      balance={balance}
      selected={selected}
      onTryOn={tryOn ? () => {} : undefined}
      onAct={() => {}}
    />,
  );

describe("ItemCard", () => {
  it("shows the art with the name as alt, the rarity word and the description", () => {
    const out = html("redeemable");
    expect(out).toContain('alt="Big Spoon"');
    expect(out).toContain(">common<");
    expect(out).toContain("Scoops soil like ice cream.");
  });
  it("puts the Try on control before the action, and reports whether it is tried on", () => {
    const out = html("redeemable");
    expect(out).toContain('aria-label="Try on Big Spoon"');
    expect(out).toContain('aria-pressed="false"');
    expect(out.indexOf("Try on Big Spoon")).toBeLessThan(out.indexOf("Redeem for 300 pts"));
    expect(html("redeemable", {}, { selected: true })).toContain('aria-pressed="true"');
  });
  it("rings a tried card in ink, not purple", () => {
    const tried = html("redeemable", {}, { selected: true });
    expect(tried).toContain("outline-foreground");
    expect(tried).not.toContain("outline-brand-purple");
  });
  it("draws no ink ring on an untried card", () => {
    expect(html("redeemable")).not.toContain("outline-foreground");
  });
  it("has no Try on control where nothing can be tried", () => {
    expect(html("owned", {}, { tryOn: false })).not.toContain("Try on");
  });
  it.each([
    ["redeemable", "Redeem for 300 pts"],
    ["guest-redeem", "Redeem for 300 pts"],
    ["owned", "Equip"],
    ["equipped", "Equipped"],
    ["revoked", "Refunded"],
    ["suspended", "On hold"],
    ["sold-out", "Sold out"],
    ["ended", "Ended"],
    ["event", "Event only"],
  ] as const)("%s state shows %s", (state, shown) => {
    expect(html(state)).toContain(`>${shown}<`);
  });
  it("keeps the shortfall focusable and explains it", () => {
    const out = html("too-poor", {}, { balance: 100 });
    expect(out).toContain("Need 200 more points");
    expect(out).toContain('aria-disabled="true"');
    expect(out).not.toMatch(/<button[^>]* disabled=""[^>]*>Need/);
  });
  it("links a sponsor gift to /sponsor with its tier and no price", () => {
    const out = html("sponsor", {
      id: "goldie",
      name: "Goldie",
      pricePoints: null,
      sponsorTier: "usd-4",
      rarity: "unobtainable",
      obtain: "sponsor",
    });
    expect(out).toContain(">Sponsor<");
    expect(out).toContain('href="/sponsor"');
    expect(out).toContain("Sponsor USD 4");
    expect(out).not.toContain(" pts");
  });
  it("marks a Request reward as a Request prize", () => {
    const out = html("request", { id: "espresso-auger", pricePoints: null });
    expect(out).toContain("Request prize");
  });
  it("shows the stock and end date of a limited item and the perk of a granting item", () => {
    const out = html("redeemable", {
      rarity: "limited",
      stock: 3,
      endsAt: "2027-01-31",
      grantsPowerUp: "peek",
    });
    expect(out).toContain("3 left");
    expect(out).toContain("Ends 31 Jan");
    expect(out).toContain("Free Peek every day");
  });
});

describe("ItemCard rarity edge", () => {
  it.each([
    ["common", "border-rarity-common-edge"],
    ["rare", "border-rarity-rare-edge"],
    ["epic", "border-rarity-epic-edge"],
    ["limited", "border-rarity-limited-edge"],
    ["unobtainable", "border-rarity-unobtainable-edge"],
  ] as const)("draws a 4px %s edge", (rarity, edge) => {
    const out = html("redeemable", { rarity });
    expect(out).toContain("border-4");
    expect(out).toContain(edge);
  });
  it("draws the sponsor gold edge on a sponsor card", () => {
    const out = html("sponsor", {
      pricePoints: null,
      sponsorTier: "usd-4",
      rarity: "unobtainable",
      obtain: "sponsor",
    });
    expect(out).toContain("border-4 border-sponsor-gold");
  });
  it("draws no rarity edge on a starter card", () => {
    const out = renderToStaticMarkup(
      <ItemCard item={item} state="owned" balance={0} starter onAct={() => {}} />,
    );
    expect(out).not.toContain("-edge");
  });
});
