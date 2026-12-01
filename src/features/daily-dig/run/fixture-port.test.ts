import { themeById, tierOf } from "@repo/shared/contract";
import { describe, expect, it } from "vitest";
import { scheduleForDate } from "../rotation";
import { addDays } from "../schedule";
import { createFixtureRunPort, fixtureToday } from "./fixture-port";
import { memoryStore } from "./pending-queue";

const DATE = "2026-12-10";

describe("fixture run", () => {
  it("plays the seven themes the rotation gives today, in round order", () => {
    const today = fixtureToday(DATE);
    expect(today.themes.map((t) => t.themeId)).toEqual(
      scheduleForDate(DATE).slots.map((s) => s.themeId),
    );
    expect(today.themes.map((t) => t.round)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const theme of today.themes) {
      expect(theme.prompt).toBe(themeById(theme.themeId)?.prompt);
    }
  });

  it("shares no theme with the next date", () => {
    const ids = new Set(fixtureToday(DATE).themes.map((t) => t.themeId));
    expect(fixtureToday(addDays(DATE, 1)).themes.filter((t) => ids.has(t.themeId))).toEqual([]);
  });

  it("marks a challenge day", () => {
    expect(fixtureToday("2026-12-17").challenge).toBe(true);
  });

  it("digs the fixed tier of a listed label and nothing for an unlisted one", async () => {
    const port = createFixtureRunPort({
      store: memoryStore(),
      now: () => new Date(`${DATE}T12:00:00Z`),
    });
    const theme = fixtureToday(DATE).themes[0];
    const label = theme?.classes.at(-1) as string;
    const dug = await port.submit({ date: DATE, round: 1, drawing: [], label, confidence: 0.1 });
    expect(tierOf(theme?.themeId ?? "", label)).toBe(6);
    expect(dug).toMatchObject({ tier: "moonstone", metres: 70, valid: true });
    const miss = await port.submit({
      date: DATE,
      round: 2,
      drawing: [],
      label: "yoga",
      confidence: 1,
    });
    expect(miss).toMatchObject({
      label: "yoga",
      tier: null,
      metres: 0,
      valid: false,
      totalMetres: 70,
    });
  });
});
