import { describe, expect, it } from "vitest";
import { thingsThatCount } from "./hints";

describe("thingsThatCount", () => {
  it("sorts the rows by readable text and marks the current guess", () => {
    expect(thingsThatCount(["hot_dog", "cake"], "cake")).toEqual([
      { label: "cake", text: "cake", current: true, used: false },
      { label: "hot_dog", text: "hot dog", current: false, used: false },
    ]);
  });

  it("sorts by the readable text, not the raw label", () => {
    const rows = thingsThatCount(["hotel", "hot_dog", "hot_air_balloon"], null);
    expect(rows.map((r) => r.text)).toEqual(["hot air balloon", "hot dog", "hotel"]);
  });

  it("marks exactly one row when the guess is listed and none otherwise", () => {
    const classes = ["moon", "star", "tree", "The_Eiffel_Tower"];
    expect(thingsThatCount(classes, "star").filter((r) => r.current)).toHaveLength(1);
    expect(thingsThatCount(classes, "cat").some((r) => r.current)).toBe(false);
    expect(thingsThatCount(classes, null).some((r) => r.current)).toBe(false);
  });

  it("gives the same rows whatever the input order", () => {
    const a = ["moon", "star", "tree", "cloud"];
    expect(thingsThatCount([...a].reverse(), "tree")).toEqual(thingsThatCount(a, "tree"));
  });

  it("marks the used labels and still lists them, in the same order", () => {
    const classes = ["moon", "star", "tree"];
    const rows = thingsThatCount(classes, null, ["star"]);
    expect(rows.map((r) => [r.label, r.used])).toEqual([
      ["moon", false],
      ["star", true],
      ["tree", false],
    ]);
    expect(thingsThatCount(classes, null, ["star"]).map((r) => r.label)).toEqual(
      thingsThatCount(classes, null).map((r) => r.label),
    );
  });

  it("carries no tier", () => {
    for (const row of thingsThatCount(["moon", "star"], "moon")) {
      expect(Object.keys(row).sort()).toEqual(["current", "label", "text", "used"]);
    }
  });
});

describe("thingsThatCount tie-breaks", () => {
  it("orders two labels with the same readable text by the raw label, whatever the input order", () => {
    expect(thingsThatCount(["hot_dog", "hot dog"], null).map((r) => r.label)).toEqual([
      "hot dog",
      "hot_dog",
    ]);
    expect(thingsThatCount(["hot dog", "hot_dog"], null).map((r) => r.label)).toEqual([
      "hot dog",
      "hot_dog",
    ]);
  });

  it("marks a guess that is not in the list as no row", () => {
    expect(thingsThatCount(["moon"], "cat", ["moon"])).toEqual([
      { label: "moon", text: "moon", current: false, used: true },
    ]);
  });
});
