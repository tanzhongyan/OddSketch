import { describe, expect, it } from "vitest";
import { site } from "~/shared/config/site";
import { buildShareText } from "./share";

describe("buildShareText", () => {
  it("catacombs result", () => {
    expect(buildShareText({ dayNumber: 12, depth: 275, stratum: "catacombs" }, "x.app")).toBe(
      "OddSketch #12 ⛏ 275 m — Catacombs\n🟩🟫🟫⬛\nx.app",
    );
  });

  it("lawn is one square", () => {
    expect(buildShareText({ dayNumber: 1, depth: 0, stratum: "lawn" }).split("\n")[1]).toBe("🟩");
  });

  it("molten core shows all six", () => {
    expect(buildShareText({ dayNumber: 9, depth: 950, stratum: "core" }).split("\n")[1]).toBe(
      "🟩🟫🟫⬛🦴🔥",
    );
  });

  it("fog is a single fog emoji and still a card", () => {
    expect(buildShareText({ dayNumber: 3, depth: 0, stratum: "fog" }, "x.app")).toBe(
      "OddSketch #3 ⛏ 0 m — Lost in the fog\n🌫\nx.app",
    );
  });

  it("the third line defaults to the site host", () => {
    expect(buildShareText({ dayNumber: 1, depth: 0, stratum: "lawn" }).split("\n")[2]).toBe(
      site.host,
    );
  });

  it("a result that carries a label never leaks it", () => {
    const r = {
      dayNumber: 5,
      depth: 80,
      stratum: "grave-row" as const,
      label: "cat",
      prompt: "Furry friends",
    };
    const text = buildShareText(r);
    expect(text).not.toContain("cat");
    expect(text).not.toContain("Furry");
  });
});
