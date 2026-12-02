import { routeContract, SPONSOR_TIER_IDS, type SponsorTierId } from "@repo/shared/contract";
import { sql } from "drizzle-orm";
import { limits } from "~/server/api/rate-limit";
import { adminProcedure } from "~/server/api/trpc";
import { PRODUCTS } from "~/server/payments/products";

const consoleRoute = adminProcedure.use(limits.admin);

const TIER_TO_PRODUCT: Record<SponsorTierId, { amountMinor: number; currency: string }> = {
  "sgd-5": PRODUCTS.sponsor_sgd_5,
  "sgd-15": PRODUCTS.sponsor_sgd_15,
  "sgd-50": PRODUCTS.sponsor_sgd_50,
};

function eachUtcDate(from: string, to: string): string[] {
  const out: string[] = [];
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  for (let ms = start; ms <= end; ms += 86_400_000) {
    out.push(new Date(ms).toISOString().slice(0, 10));
  }
  return out;
}

/** Read-only Overview, top labels, ad slot and revenue queries bounded by Date_Range. */
export const analyticsRoutes = {
  overview: consoleRoute
    .input(routeContract["admin.analytics.overview"].input)
    .output(routeContract["admin.analytics.overview"].output)
    .query(async ({ ctx, input }) => {
      const [diggers, firstTime, activated, shares, matches, votesCast] = await Promise.all([
        ctx.db.execute<{ date: string; count: number }>(sql`
          select date::text as date, count(distinct player_id)::int as count
          from daily_submissions
          where date >= ${input.from} and date <= ${input.to}
          group by date
        `),
        ctx.db.execute<{ date: string; count: number }>(sql`
          select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as date, count(*)::int as count
          from players
          where created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by 1
        `),
        ctx.db.execute<{ date: string; count: number }>(sql`
          select to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD') as date, count(distinct p.id)::int as count
          from players p
          inner join product_events e
            on e.player_id = p.id
            and e.name = 'activated'
            and to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD') = to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD')
          where p.created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and p.created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by 1
        `),
        ctx.db.execute<{ date: string; count: number }>(sql`
          select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as date, count(*)::int as count
          from product_events
          where name = 'share_copied'
            and created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by 1
        `),
        ctx.db.execute<{ date: string; count: number }>(sql`
          select to_char(ended_at at time zone 'UTC', 'YYYY-MM-DD') as date, count(*)::int as count
          from match_results
          where ended_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and ended_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by 1
        `),
        ctx.db.execute<{ date: string; count: number }>(sql`
          select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as date, count(*)::int as count
          from votes
          where created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
            and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
          group by 1
        `),
      ]);

      const toMap = (rows: Iterable<{ date: string; count: number }>) => {
        const m = new Map<string, number>();
        for (const r of rows) m.set(r.date, r.count);
        return m;
      };

      const diggersMap = toMap(diggers);
      const firstTimeMap = toMap(firstTime);
      const activatedMap = toMap(activated);
      const sharesMap = toMap(shares);
      const matchesMap = toMap(matches);
      const votesMap = toMap(votesCast);

      return eachUtcDate(input.from, input.to).map((date) => {
        const dailyDiggers = diggersMap.get(date) ?? null;
        const firstTimePlayers = firstTimeMap.get(date) ?? null;
        const activatedCount = activatedMap.get(date) ?? 0;
        const shareCount = sharesMap.get(date) ?? 0;

        return {
          date,
          dailyDiggers,
          firstTimePlayers,
          activationRate:
            firstTimePlayers !== null && firstTimePlayers > 0
              ? activatedCount / firstTimePlayers
              : null,
          shareRate: dailyDiggers !== null && dailyDiggers > 0 ? shareCount / dailyDiggers : null,
          roomMatchesFinished: matchesMap.get(date) ?? null,
          requestVotesCast: votesMap.get(date) ?? null,
        };
      });
    }),

  topLabels: consoleRoute
    .input(routeContract["admin.analytics.topLabels"].input)
    .output(routeContract["admin.analytics.topLabels"].output)
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db.execute<{ label: string; count: number }>(sql`
        select label, count(*)::int as count
        from daily_submissions
        where date = ${input.date}
          and round = ${input.round}
          and valid = true
          and label is not null
        group by label
        order by count(*) desc, label asc
        limit 20
      `);
      return [...rows].map((r) => ({ label: r.label, count: r.count }));
    }),

  ads: consoleRoute
    .input(routeContract["admin.analytics.ads"].input)
    .output(routeContract["admin.analytics.ads"].output)
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db.execute<{
        date: string;
        slot: string;
        impressions: number;
        house_cards: number;
      }>(sql`
        select
          to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as date,
          slot,
          count(*) filter (where name = 'impression')::int as impressions,
          count(*) filter (where name = 'house_card_shown')::int as house_cards
        from product_events
        where name in ('impression', 'house_card_shown')
          and slot is not null
          and created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
          and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
        group by 1, 2
        order by 1 asc, 2 asc
      `);

      return [...rows].map((row) => {
        const total = row.impressions + row.house_cards;
        return {
          date: row.date,
          slot: row.slot,
          impressions: total > 0 ? row.impressions : null,
          houseCards: total > 0 ? row.house_cards : null,
          houseCardRate: total > 0 ? row.house_cards / total : null,
        };
      });
    }),

  revenue: consoleRoute
    .input(routeContract["admin.analytics.revenue"].input)
    .output(routeContract["admin.analytics.revenue"].output)
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db.execute<{
        month: string;
        event_type: string;
        payment_status: string | null;
        charge_key: string;
        tier: string | null;
        currency: string | null;
        amount_minor: number | null;
      }>(sql`
        select
          to_char(created_at at time zone 'UTC', 'YYYY-MM') as month,
          type as event_type,
          payload->'data'->'object'->>'payment_status' as payment_status,
          coalesce(
            nullif(payload->'data'->'object'->>'id', ''),
            nullif(payload->'data'->'object'->'metadata'->>'orderId', ''),
            nullif(payload->'data'->'object'->'charge'->'metadata'->>'orderId', ''),
            nullif(payload->'_resolvedMetadata'->>'orderId', ''),
            id::text
          ) as charge_key,
          coalesce(
            nullif(payload->'data'->'object'->'metadata'->>'tier', ''),
            nullif(payload->'data'->'object'->'charge'->'metadata'->>'tier', ''),
            nullif(payload->'_resolvedMetadata'->>'tier', '')
          ) as tier,
          upper(payload->'data'->'object'->>'currency') as currency,
          coalesce(
            (payload->'data'->'object'->>'amount_total')::int,
            (payload->'data'->'object'->>'amount_refunded')::int,
            (payload->'data'->'object'->>'amount')::int
          ) as amount_minor
        from webhook_events
        where status = 'processed'
          and type in (
            'checkout.session.completed',
            'checkout.session.async_payment_succeeded',
            'charge.refunded',
            'charge.dispute.created'
          )
          and created_at >= ((${input.from})::date)::timestamp at time zone 'UTC'
          and created_at < (((${input.to})::date + 1))::timestamp at time zone 'UTC'
        order by created_at asc, id asc
      `);

      type Bucket = {
        month: string;
        tier: SponsorTierId;
        currency: string;
        paidCount: number;
        paidMinor: number;
        refundedCount: number;
        refundedMinor: number;
        disputedCount: number;
        disputedMinor: number;
      };
      const buckets = new Map<string, Bucket>();
      const seenRefundByCharge = new Map<string, number>();

      for (const row of rows) {
        if (!row.tier || !(SPONSOR_TIER_IDS as readonly string[]).includes(row.tier)) continue;
        const isCheckoutEvent =
          row.event_type === "checkout.session.completed" ||
          row.event_type === "checkout.session.async_payment_succeeded";
        if (isCheckoutEvent && row.payment_status !== "paid") continue;
        const tier = row.tier as SponsorTierId;
        const product = TIER_TO_PRODUCT[tier];
        const currency =
          row.currency && /^[A-Z]{3}$/.test(row.currency) ? row.currency : product.currency;
        const amount = row.amount_minor ?? product.amountMinor;
        const key = `${row.month}:${tier}:${currency}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            month: row.month,
            tier,
            currency,
            paidCount: 0,
            paidMinor: 0,
            refundedCount: 0,
            refundedMinor: 0,
            disputedCount: 0,
            disputedMinor: 0,
          };
          buckets.set(key, bucket);
        }
        if (isCheckoutEvent) {
          bucket.paidCount += 1;
          bucket.paidMinor += amount;
        } else if (row.event_type === "charge.refunded") {
          const chargeKey = `${tier}:${currency}:${row.charge_key}`;
          const prev = seenRefundByCharge.get(chargeKey);
          if (prev === undefined) {
            bucket.refundedCount += 1;
            bucket.refundedMinor += amount;
            seenRefundByCharge.set(chargeKey, amount);
          } else {
            bucket.refundedMinor += Math.max(0, amount - prev);
            seenRefundByCharge.set(chargeKey, Math.max(prev, amount));
          }
        } else if (row.event_type === "charge.dispute.created") {
          bucket.disputedCount += 1;
          bucket.disputedMinor += amount;
        }
      }

      return [...buckets.values()]
        .sort(
          (a, b) =>
            a.month.localeCompare(b.month) ||
            a.tier.localeCompare(b.tier) ||
            a.currency.localeCompare(b.currency),
        )
        .map((b) => ({
          ...b,
          netMinor: b.paidMinor - b.refundedMinor,
        }));
    }),
};
