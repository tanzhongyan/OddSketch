import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { db } from "~/server/db";
import { dailySubmissions, players } from "~/server/db/schema";
import { addDays } from "../schedule";
import { getSummary, insertSubmission } from "./service";

const createdPlayers: string[] = [];

afterEach(async () => {
  for (const id of createdPlayers.splice(0)) {
    await db.delete(dailySubmissions).where(eq(dailySubmissions.playerId, id));
    await db.delete(players).where(eq(players.id, id));
  }
});

const newPlayer = async () => {
  const id = randomUUID();
  createdPlayers.push(id);
  await db.insert(players).values({ id, handle: `frame-${id.slice(0, 8)}` });
  return id;
};

describe("getSummary carries the frame and pen of each round", () => {
  it("returns the saved frame and pen on the round, and null when none were saved", async () => {
    const playerId = await newPlayer();
    const date = "2031-04-01";
    for (let round = 1; round <= 7; round += 1) {
      await insertSubmission(db, {
        playerId,
        date,
        round,
        label: null,
        confidence: 0,
        valid: false,
        tier: null,
        depth: 0,
        strokes: makeFakeDrawing(round) as never,
        ...(round === 1 ? { frame: "crust-frame", pen: "comet-crayon" } : {}),
      });
    }
    const summary = await getSummary(db, new Date("2031-04-02T12:00:00Z"), playerId, date);
    expect(summary.rounds[0]).toMatchObject({ frame: "crust-frame", pen: "comet-crayon" });
    expect(summary.rounds[1]).toMatchObject({ frame: null, pen: null });
  });
});

describe("insertSubmission frame and pen", () => {
  it("stores the artist's frame and pen on the Daily Dig submission", async () => {
    const playerId = await newPlayer();
    const date = addDays("2031-03-01", 1);
    const inserted = await insertSubmission(db, {
      playerId,
      date,
      round: 1,
      label: "cat",
      confidence: 0.9,
      valid: true,
      tier: 1,
      depth: 10,
      strokes: makeFakeDrawing(1) as never,
      frame: "washi-tape",
      pen: "comet-crayon",
    });
    const [row] = await db
      .select({ frame: dailySubmissions.frame, pen: dailySubmissions.pen })
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, inserted?.id ?? -1));
    expect(row).toEqual({ frame: "washi-tape", pen: "comet-crayon" });
  });

  it("stores null when no frame or pen is passed", async () => {
    const playerId = await newPlayer();
    const inserted = await insertSubmission(db, {
      playerId,
      date: addDays("2031-03-01", 2),
      round: 1,
      label: null,
      confidence: 0,
      valid: false,
      tier: null,
      depth: 0,
      strokes: null,
    });
    const [row] = await db
      .select({ frame: dailySubmissions.frame, pen: dailySubmissions.pen })
      .from(dailySubmissions)
      .where(eq(dailySubmissions.id, inserted?.id ?? -1));
    expect(row).toEqual({ frame: null, pen: null });
  });
});
