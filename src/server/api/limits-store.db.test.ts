import { randomUUID } from "node:crypto";
import { like } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { rateLimits } from "~/server/db/schema";
import { limits } from "./rate-limit";
import { callerAs } from "./test-session";
import { createTRPCRouter, publicProcedure } from "./trpc";

const session = (id: string): SessionUser => ({
  id,
  aal: "aal1",
  totpAt: null,
  linked: true,
  provider: null,
});

const router = createTRPCRouter({
  read: publicProcedure.use(limits.read).query(() => "ok"),
  write: publicProcedure.use(limits.write).query(() => "ok"),
});

const rowsFor = async (id: string) =>
  (
    await db
      .select()
      .from(rateLimits)
      .where(like(rateLimits.key, `%:u:${id}`))
  ).length;

describe("rate-limit stores", () => {
  it("counts reads in memory and writes no rate_limits row", async () => {
    const id = randomUUID();
    const caller = callerAs(session(id), router);
    await caller.read();
    await caller.read();
    expect(await rowsFor(id)).toBe(0);
  });

  it("keeps counting write-class calls in the database", async () => {
    const id = randomUUID();
    await callerAs(session(id), router).write();
    expect(await rowsFor(id)).toBe(1);
  });
});
