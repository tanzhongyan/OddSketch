import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Dialog } from "~/shared/components/ui/dialog";
import type { Cosmetic } from "../ports";
import type { ItemState } from "../view-model";
import { BuyPanel } from "./buy-dialog";
import { ItemCard } from "./item-card";

const item: Cosmetic = {
  id: "big-spoon",
  kind: "tool",
  name: "Big Spoon",
  description: "",
  image: "/cosmetics/big-spoon.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
};
const html = (state: ItemState, over: Partial<Cosmetic> = {}, selected = false) =>
  renderToStaticMarkup(
    <ItemCard item={{ ...item, ...over }} state={state} selected={selected} onSelect={() => {}} />,
  );

describe("ItemCard", () => {
  it("shows the art with the name as alt, the rarity word and the description", () => {
    const out = html("buyable");
    expect(out).toContain('alt="Big Spoon"');
    expect(out).toContain(">common<");
    expect(out).toContain("Scoops soil like ice cream.");
  });
  it("is one select button that reports whether it is selected", () => {
    expect(html("buyable")).toContain('aria-pressed="false"');
    expect(html("buyable", {}, true)).toContain('aria-pressed="true"');
  });
  it.each([
    ["buyable", "300 pts"],
    ["too-poor", "300 pts"],
    ["owned", "Owned"],
    ["equipped", "Equipped"],
    ["revoked", "Refunded"],
    ["sold-out", "Sold out"],
  ] as const)("%s state shows %s in the foot", (state, shown) => {
    expect(html(state)).toContain(shown);
  });
  it("marks a sponsor gift with the gold chip and its tier instead of a price", () => {
    const out = html("exclusive", {
      id: "goldie",
      name: "Goldie",
      pricePoints: null,
      sponsorTier: "sgd-15",
      rarity: "unobtainable",
      obtain: "sponsor",
    });
    expect(out).toContain(">Sponsor<");
    expect(out).toContain("Sponsor SGD 15");
    expect(out).not.toContain(" pts");
  });
  it("marks a Request reward with the Request chip and the requester", () => {
    const out = html("exclusive", { id: "espresso-auger", pricePoints: null });
    expect(out).toContain(">Request<");
    expect(out).toContain("Win a Grave Grounds Coffee request");
  });
  it("shows the stock left on a buyable item", () => {
    expect(html("buyable", { stock: 3 })).toContain("3 left");
  });
});

describe("BuyPanel", () => {
  it("names the item, the price and the balance after", () => {
    const out = renderToStaticMarkup(
      <Dialog open>
        <BuyPanel
          item={item}
          price={300}
          balance={520}
          pending={false}
          error={null}
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </Dialog>,
    );
    expect(out).toContain("Buy Big Spoon?");
    expect(out).toContain("300 points");
    expect(out).toContain(">220<");
  });
  it("disables both buttons while pending and shows the error", () => {
    const out = renderToStaticMarkup(
      <Dialog open>
        <BuyPanel
          item={item}
          price={300}
          balance={520}
          pending
          error="Not enough points"
          onConfirm={() => {}}
          onCancel={() => {}}
        />
      </Dialog>,
    );
    expect(out.match(/ disabled=""/g)).toHaveLength(2);
    expect(out).toContain("Not enough points");
    expect(out).toContain("Buying...");
  });
});
