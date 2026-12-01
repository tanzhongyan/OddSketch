import { describe, expect, it } from "vitest";
import { site } from "./site";

const sections = [...site.legal.terms, ...site.legal.privacy, ...site.legal.refund];
const strings = sections.flatMap((section) => [section.heading, ...section.body]);
const all = strings.join("\n");

describe("legal copy", () => {
  it("names no file", () => {
    expect(all).not.toMatch(/\b[\w-]+\.(md|mdx|ts|tsx|js|mjs|json|ya?ml|txt|sql|css|html)\b/i);
  });

  it("mentions no subscription or billing portal", () => {
    expect(all.toLowerCase()).not.toContain("subscription");
    expect(all.toLowerCase()).not.toContain("billing portal");
  });

  it("gives the age rule with the parent or guardian agreement", () => {
    const terms = site.legal.terms.flatMap((s) => s.body).join(" ");
    expect(terms).toContain("You need to be 13 or older to play.");
    expect(terms).toContain(
      "If you are under 18, a parent or guardian must agree before you make a sponsor purchase.",
    );
  });

  it("says points and cosmetics have no cash value and never turn into money", () => {
    const terms = site.legal.terms.flatMap((s) => s.body).join(" ");
    expect(terms).toContain(
      "Points and cosmetics have no cash value, are never sold on their own and never turn into money.",
    );
  });

  it("says a refund removes the supporter item and the unspent bonus points", () => {
    const refund = site.legal.refund.flatMap((s) => s.body).join(" ");
    expect(refund).toContain("Sponsor purchases are one-off payments.");
    expect(refund).toContain(
      "A refund removes the supporter item and the bonus points from that purchase that you have not spent yet.",
    );
  });

  it("tells players where to ask for a copy or deletion of their data", () => {
    const privacy = site.legal.privacy.flatMap((s) => s.body).join(" ");
    expect(privacy).toContain(
      `Write to ${site.legal.contactEmail} for a copy of your data or to delete your account.`,
    );
  });

  it("keeps the section order of the drafts", () => {
    expect(site.legal.terms.map((s) => s.heading)).toEqual([
      "The game",
      "Your drawings",
      "Fair play",
      "Points and cosmetics",
      "Sponsor purchases",
      "Age",
      "Changes",
    ]);
    expect(site.legal.privacy.map((s) => s.heading)).toEqual([
      "What we collect",
      "What we do not keep",
      "Why",
      "Google sign-in",
      "Who helps us",
      "Analytics",
      "How long",
      "Your choices",
    ]);
    expect(site.legal.refund.map((s) => s.heading)).toEqual([
      "One-off",
      "How",
      "What it removes",
      "Points",
    ]);
  });
});
