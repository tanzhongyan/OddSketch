import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Cosmetic } from "~/features/shop";
import { PickerContent } from "./cosmetic-picker";

const tool = (over: Partial<Cosmetic> = {}): Cosmetic => ({
  id: "pointy-pete",
  kind: "tool",
  name: "Pointy Pete",
  description: "A sharp little pick.",
  image: "/cosmetics/pointy-pete.svg",
  rarity: "common",
  obtain: "points",
  pricePoints: 1100,
  sponsorTier: null,
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
  ...over,
});

const owned = [
  { item: tool(), owned: true, equipped: true, priceLabel: null },
  {
    item: tool({ id: "twirly-drill", name: "Twirly Drill" }),
    owned: true,
    equipped: false,
    priceLabel: null,
  },
];
const locked = [
  {
    item: tool({ id: "gold-drill", name: "Gold Drill", rarity: "limited" }),
    owned: false,
    equipped: false,
    priceLabel: "1,100 pts",
  },
  {
    item: tool({
      id: "golden-spoon",
      name: "The Golden Spoon",
      rarity: "unobtainable",
      obtain: "sponsor",
      pricePoints: null,
    }),
    owned: false,
    equipped: false,
    priceLabel: "Sponsor",
  },
];

const html = (over: Partial<Parameters<typeof PickerContent>[0]> = {}) =>
  renderToStaticMarkup(
    <PickerContent
      kind="tool"
      tiles={{ owned, locked }}
      pendingId={null}
      onEquip={() => {}}
      {...over}
    />,
  );

describe("PickerContent", () => {
  it("titles the picker for the kind and says how to pick", () => {
    const out = html();
    expect(out).toContain("Change tool");
    expect(out).toContain("Tap one to equip it");
  });

  it("names each owned tile for screen readers and marks the equipped one", () => {
    const out = html();
    expect(out).toContain('aria-label="Equip Pointy Pete"');
    expect(out).toContain('aria-label="Equip Twirly Drill"');
    expect(out).toContain("Equipped");
    expect(out).toContain('aria-pressed="true"');
  });

  it("shows locked items greyed with a lock and links them to the shop tab of the kind", () => {
    const out = html();
    expect(out).toContain('href="/shop?kind=tool"');
    expect(out).toContain('aria-label="Get Gold Drill in the shop"');
    expect(out).toContain("1,100 pts");
    expect(out).toContain("Sponsor");
    expect(out).toContain("opacity-50");
  });

  it("puts owned items under Yours and locked items under In the shop", () => {
    const out = html();
    expect(out.indexOf("Yours")).toBeLessThan(out.indexOf("In the shop"));
  });

  it("hides the In the shop section when no locked item exists", () => {
    expect(html({ tiles: { owned, locked: [] } })).not.toContain("In the shop");
  });

  it("shows Equipping on the tile in flight and disables the others", () => {
    const out = html({ pendingId: "twirly-drill" });
    expect(out).toContain("Equipping...");
    expect(out.match(/ disabled=""/g)?.length).toBe(2);
  });
});
