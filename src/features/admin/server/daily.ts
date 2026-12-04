import { routeContract, type ScheduleDay, themeById, themeLabels } from "@repo/shared/contract";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  clearOverride,
  invalidateDailyPrompt,
  overridePrompt,
  scheduleView,
  themeFailRates,
} from "~/features/daily-dig/server";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { recordAudit } from "~/server/auth/audit";
import type { Db } from "~/server/db";
import { adminAudit } from "~/server/db/schema";

const DAY_MAX_SHARED_CLASSES = 2;
const DAY_MAX_HARD = 3;

const consoleRoute = adminProcedure.use(limits.admin);

/** Explains override rule violations with the failing theme names and shared classes. */
function assertOverrideRules(themeIds: readonly string[]): void {
  const themes = themeIds.map((id) => {
    const theme = themeById(id);
    if (!theme) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `Unknown theme: ${id}` });
    }
    return theme;
  });

  const labelSets = themes.map((theme) => new Set(themeLabels(theme)));
  for (let i = 0; i < themes.length; i += 1) {
    for (let j = i + 1; j < themes.length; j += 1) {
      const a = themes[i];
      const b = themes[j];
      const setA = labelSets[i];
      const setB = labelSets[j];
      if (!a || !b || !setA || !setB) continue;
      if (a.id === b.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Theme "${a.prompt}" (${a.id}) appears more than once`,
        });
      }
      const shared = [...setA].filter((label) => setB.has(label)).sort();
      if (shared.length > DAY_MAX_SHARED_CLASSES) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Themes "${a.prompt}" (${a.id}) and "${b.prompt}" (${b.id}) share ${shared.length} classes: ${shared.join(", ")}`,
        });
      }
    }
  }

  const hard = themes.filter((theme) => theme.difficulty === "hard");
  if (hard.length > DAY_MAX_HARD) {
    const names = hard.map((theme) => `"${theme.prompt}" (${theme.id})`).join(", ");
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `At most ${DAY_MAX_HARD} hard themes allowed; got ${hard.length}: ${names}`,
    });
  }
}

async function latestOverrides(
  db: Db,
  dates: readonly string[],
): Promise<Map<string, { by: string; at: string }>> {
  const byDate = new Map<string, { by: string; at: string }>();
  if (dates.length === 0) return byDate;

  const rows = await db
    .select({
      targetId: adminAudit.targetId,
      actorId: adminAudit.actorId,
      at: adminAudit.at,
    })
    .from(adminAudit)
    .where(
      and(
        eq(adminAudit.action, "daily.override"),
        eq(adminAudit.result, "ok"),
        inArray(adminAudit.targetId, [...dates]),
      ),
    )
    .orderBy(desc(adminAudit.at), desc(adminAudit.id));

  for (const row of rows) {
    if (!row.targetId || !row.actorId || byDate.has(row.targetId)) continue;
    byDate.set(row.targetId, { by: row.actorId, at: row.at.toISOString() });
  }
  return byDate;
}

/** Daily schedule and theme fail-rate routes. */
export const dailyRoutes = {
  schedule: consoleRoute
    .input(routeContract["admin.daily.schedule"].input)
    .output(routeContract["admin.daily.schedule"].output)
    .query(async ({ ctx, input }): Promise<ScheduleDay[]> => {
      const days = await scheduleView(ctx.db, input);
      const overrideDates = days.filter((d) => d.source === "override").map((d) => d.date);
      const auditMap = await latestOverrides(ctx.db, overrideDates);

      return days.map((day) => {
        const override = day.source === "override" ? auditMap.get(day.date) : undefined;
        return {
          date: day.date,
          themeIds: day.themeIds,
          source: day.source,
          played: day.played,
          ...(override ? { override } : {}),
        };
      });
    }),

  override: consoleRoute
    .input(routeContract["admin.daily.override"].input)
    .output(routeContract["admin.daily.override"].output)
    .mutation(async ({ ctx, input }): Promise<ScheduleDay> => {
      assertOverrideRules(input.themeIds);
      const at = new Date().toISOString();
      const row = await overridePrompt(ctx.db, {
        date: input.date,
        themeIds: input.themeIds,
        actorId: ctx.ownerId,
        afterWrite: async (tx, stored) => {
          await recordAudit(tx, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "daily.override",
            targetType: "daily_date",
            targetId: stored.date,
            detail: { themeIds: stored.themeIds },
            result: "ok",
            requestId: ctx.requestId,
          });
        },
      });
      invalidateDailyPrompt();
      const [view] = await scheduleView(ctx.db, { from: row.date, to: row.date });
      const source = view?.source ?? "override";
      return {
        date: row.date,
        themeIds: row.themeIds,
        source,
        played: false,
        ...(source === "override" ? { override: { by: ctx.ownerId, at } } : {}),
      };
    }),

  clearOverride: consoleRoute
    .input(routeContract["admin.daily.clearOverride"].input)
    .output(routeContract["admin.daily.clearOverride"].output)
    .mutation(async ({ ctx, input }): Promise<ScheduleDay> => {
      const row = await clearOverride(ctx.db, {
        date: input.date,
        actorId: ctx.ownerId,
        afterWrite: async (tx, stored) => {
          await recordAudit(tx, {
            actorId: ctx.ownerId,
            actorRole: ctx.adminRole,
            action: "daily.clear_override",
            targetType: "daily_date",
            targetId: stored.date,
            detail: { themeIds: stored.themeIds },
            result: "ok",
            requestId: ctx.requestId,
          });
        },
      });
      invalidateDailyPrompt();
      return {
        date: row.date,
        themeIds: row.themeIds,
        source: "rotation",
        played: false,
      };
    }),
};

export const themeFailRatesRoute = consoleRoute
  .input(routeContract["admin.themeFailRates"].input)
  .output(routeContract["admin.themeFailRates"].output)
  .query(async ({ ctx, input }) => {
    const rows = await themeFailRates(ctx.db, input);
    return rows.map((row) => ({
      themeId: row.themeId,
      rounds: row.rounds,
      failRounds: row.failRounds,
      failRate: row.rounds === 0 ? 0 : row.failRounds / row.rounds,
      timeoutShare: row.rounds === 0 ? 0 : row.nullLabelRounds / row.rounds,
      classes: row.classes.map((c) => ({ label: c.label, confirmed: c.confirmedRounds })),
    }));
  });
