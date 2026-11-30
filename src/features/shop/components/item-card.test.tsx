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
  image: "/cosmetics/big-spoon.svg",
  rarity: "common",
  pricePoints: 300,
  sponsorTier: null,
  stock: null,
};
const html = (state: ItemState, over: Partial<Cosmetic> = {}, balance = 520) =>
  renderToStaticMarkup(
    <ItemCard
      item={{ ...item, ...over }}
      state={state}
      balance={balance}
      onBuy={() => {}}
      onEquip={() => {}}
    />,
  );

describe("ItemCard", () => {
  it("always shows the name as image alt and the rarity word", () => {
    const out = html("buyable");
    expect(out).toContain('alt="Big Spoon"');
    expect(out).toContain(">common<");
  });
  it.each([
    ["buyable", ["300", "Buy"], ["Equip", "Need"]],
    ["too-poor", ["Need 280 more points", "Buy"], ["Equip"]],
    ["owned", ["Owned", "Equip"], ["Buy Big"]],
    ["equipped", ["Equipped"], ["Equip Big", "Buy"]],
    ["revoked", ["Refunded"], ["Equip", "Buy"]],
    ["sold-out", ["Sold out"], ["Buy", "Equip"]],
  ] as const)("%s state shows %j and hides %j", (state, shown, hidden) => {
    const out = html(state, {}, state === "too-poor" ? 20 : 520);
    for (const text of shown) expect(out).toContain(text);
    for (const text of hidden) expect(out).not.toContain(text);
  });
  it("shows the exclusive tag with a link instead of a price", () => {
    const out = html("exclusive", {
      pricePoints: null,
      sponsorTier: "sgd-15",
      rarity: "legendary",
    });
    expect(out).toContain("Sponsor exclusive");
    expect(out).toContain('href="/sponsor"');
    expect(out).not.toContain(" pts");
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
