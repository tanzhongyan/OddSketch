import { routeContract } from "@repo/shared/contract";
import { and, eq, gt, sql } from "drizzle-orm";
import { currentFlags } from "~/features/shop/server";
import { trackServer } from "~/server/analytics";
import { appError } from "~/server/api/app-error";
import { limits } from "~/server/api/rate-limit";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import { partnerApplications } from "~/server/db/schema";

const contract = routeContract["partners.submit"];

/** A second application with the same email and brand inside this window adds no row. */
export const PARTNER_REPEAT_WINDOW_MS = 24 * 60 * 60 * 1000;

export const partnersRouter = createTRPCRouter({
  submit: publicProcedure
    .input(contract.input)
    .use(limits.partnerApply)
    .output(contract.output)
    .mutation(async ({ ctx, input }) => {
      if (!(await currentFlags()).partner_form) {
        throw appError("feature_disabled", "Applications are closed");
      }
      if (input.fax !== "") return { ok: true as const };

      const since = new Date(Date.now() - PARTNER_REPEAT_WINDOW_MS);
      const [repeat] = await ctx.db
        .select({ id: partnerApplications.id })
        .from(partnerApplications)
        .where(
          and(
            sql`lower(${partnerApplications.email}) = lower(${input.email})`,
            eq(partnerApplications.brand, input.brand),
            gt(partnerApplications.createdAt, since),
          ),
        )
        .limit(1);
      if (repeat) return { ok: true as const };

      await ctx.db.insert(partnerApplications).values({
        brand: input.brand,
        contactName: input.contactName,
        email: input.email,
        website: input.website,
        idea: input.idea,
        timing: input.timing,
      });

      await trackServer({
        event: "partner_applied",
        properties: { timing: input.timing },
        processPersonProfile: false,
      });
      return { ok: true as const };
    }),
});
