import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Cosmetic } from "../ports";
import { ItemCard } from "./item-card";

const goldie: Cosmetic = {
  id: "goldie",
  kind: "character",
  name: "Goldie",
  description: "Blobby in a gold-foil sheet and a paper crown",
  image: "/cosmetics/goldie.svg",
  rarity: "unobtainable",
  obtain: "sponsor",
  pricePoints: null,
  sponsorTier: "usd-4",
  stock: null,
  endsAt: null,
  grantsPowerUp: null,
};

describe("ItemCard wide", () => {
  it("badges a tried sponsor card and keeps its rarity edge", () => {
    const out = renderToStaticMarkup(
      <ItemCard
        wide
        selected
        item={goldie}
        state="sponsor"
        balance={0}
        onAct={() => undefined}
        action={<span>Sponsor USD 4</span>}
      />,
    );
    expect(out).toContain('data-badge="trying"');
    expect(out).toContain("Sponsored");
    expect(out).toContain("border-rarity-unobtainable-edge");
    expect(out).not.toContain("border-sponsor-gold");
  });

  it("lays the picture on the left and the text and the caller's action on the right", () => {
    const out = renderToStaticMarkup(
      <ItemCard
        wide
        item={goldie}
        state="sponsor"
        balance={0}
        onAct={() => undefined}
        action={<span>Sponsor USD 4</span>}
      />,
    );
    expect(out).toContain("grid-cols-[minmax(0,2fr)_minmax(0,3fr)]");
    expect(out).toContain("Sponsor USD 4");
    expect(out).toContain("Goldie");
  });

  it("shows only the caller's Owned text when the item is owned, with no button", () => {
    const out = renderToStaticMarkup(
      <ItemCard
        wide
        item={goldie}
        state="owned"
        balance={0}
        onAct={() => undefined}
        action={<p>Owned</p>}
      />,
    );
    expect(out).toContain("Owned");
    expect(out).not.toContain("<button");
    expect(out).not.toContain("Sponsor USD");
  });
});

describe("ItemCard feature", () => {
  const out = renderToStaticMarkup(
    <ItemCard
      feature
      item={goldie}
      state="sponsor"
      balance={0}
      onTryOn={() => {}}
      onAct={() => {}}
    />,
  );

  it("stacks on a phone and puts the capped picture beside the text from 700 px", () => {
    expect(out).toContain("flex flex-col");
    expect(out).toContain("min-[700px]:grid-cols-2");
    expect(out).toContain("min-[700px]:h-36");
    expect(out).not.toContain("row-span");
  });

  it("keeps the Try on control, the rarity edge, the ribbon and the USD price", () => {
    expect(out).toContain('aria-label="Try on Goldie"');
    expect(out).toContain("border-rarity-unobtainable-edge");
    expect(out).toContain("Sponsored");
    expect(out).toContain("Sponsor USD 4");
    expect(out.indexOf("Try on Goldie")).toBeLessThan(out.indexOf("Sponsor USD 4"));
  });
});
