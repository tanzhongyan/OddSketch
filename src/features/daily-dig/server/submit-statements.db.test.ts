import { randomUUID } from "node:crypto";
import { themeById } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import type postgres from "postgres";
import { describe, expect, it } from "vitest";
import { makeFakeDrawing } from "~/features/canvas-engine";
import { db } from "~/server/db";
import { dailyPrompts, players } from "~/server/db/schema";
import { addDays } from "../schedule";
import type { SubmitInput } from "../schemas/daily";
import { ensurePrompt, submitDaily } from "./service";

const MAX_IN_TRANSACTION = 6;

const conn = (globalThis as unknown as { conn: postgres.Sql }).conn;

/** The SQL text of every statement the connection sends while `run` executes. */
async function statementsDuring(run: () => Promise<unknown>): Promise<string[]> {
  const seen: string[] = [];
  const options = conn.options as { debug?: unknown };
  const previous = options.debug;
  options.debug = (_id: number, text: string) => {
    seen.push(text);
  };
  try {
    await run();
  } finally {
    options.debug = previous;
  }
  return seen;
}

/** Statements between the transaction's begin and commit. */
const insideTransaction = (statements: string[]) => {
  const start = statements.findIndex((text) => /^begin/i.test(text.trim()));
  const end = statements.findIndex((text, i) => i > start && /^commit/i.test(text.trim()));
  return statements.slice(start + 1, end);
};

describe("daily.submit round trips", () => {
  it("stays within the statement budget inside its transaction, on a cold and a warm prompt", async () => {
    const id = randomUUID();
    await db.insert(players).values({ id, handle: `count-${id.slice(0, 8)}` });
    const date = addDays("2031-03-01", Math.floor(Math.random() * 300));
    const now = new Date(`${date}T12:00:00Z`);
    const prompt = await ensurePrompt(db, date);
    const labelFor = (round: number) =>
      themeById(prompt.themeIds[round - 1] ?? "")?.classes[0]?.label ?? "";
    await db.delete(dailyPrompts).where(eq(dailyPrompts.date, date));

    const input = (round: number): SubmitInput => ({
      date,
      round,
      drawing: makeFakeDrawing(round) as unknown as SubmitInput["drawing"],
      label: labelFor(round),
      confidence: 0.9,
    });

    const cold = await statementsDuring(() => submitDaily(db, now, id, input(1)));
    const warm = await statementsDuring(() => submitDaily(db, now, id, input(2)));

    expect(insideTransaction(cold).length).toBeLessThanOrEqual(MAX_IN_TRANSACTION);
    expect(insideTransaction(warm).length).toBeLessThanOrEqual(MAX_IN_TRANSACTION);
  });
});
