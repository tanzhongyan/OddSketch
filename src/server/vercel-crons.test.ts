import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const config = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "../../vercel.json"), "utf8"),
) as { regions?: string[]; crons?: { path: string; schedule: string }[] };

describe("vercel.json crons", () => {
  it("vercel.json schedules the retention cron route once a day", () => {
    const entry = config.crons?.find((cron) => cron.path === "/api/cron/retention");
    expect(entry).toBeDefined();
    const fields = entry?.schedule.split(" ") ?? [];
    expect(fields).toHaveLength(5);
    const [minute, hour, dayOfMonth, month, dayOfWeek] = fields;
    expect(minute).toMatch(/^\d+$/);
    expect(hour).toMatch(/^\d+$/);
    expect([dayOfMonth, month, dayOfWeek]).toEqual(["*", "*", "*"]);
  });

  it("vercel.json lists no other cron path", () => {
    expect(config.crons?.map((cron) => cron.path)).toEqual(["/api/cron/retention"]);
  });

  it("keeps the region", () => {
    expect(config.regions).toEqual(["sin1"]);
  });
});
