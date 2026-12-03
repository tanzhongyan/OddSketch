import { createHmac, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { seedCatalogue } from "~/features/cosmetics/server/catalogue-seed";
import { __setAnalyticsAdapterForTests } from "~/server/analytics";
import { callerAs } from "~/server/api/test-session";
import type { SessionUser } from "~/server/auth";
import { db } from "~/server/db";
import { orderStatusAudit, orders } from "~/server/db/schema";
import "~/features/cosmetics/server"; // registers the sponsor entitlement hook with the port
import { POST } from "./route";

const sign = (body: string, secret: string, offsetSeconds = 0): string => {
  const timestamp = (Math.floor(Date.now() / 1000) + offsetSeconds).toString();
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return `t=${timestamp},v1=${signature}`;
};

const postEvent = (body: string, signature: string) =>
  POST(
    new Request("http://localhost/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": signature },
      body,
    }),
  );

const linked = (): SessionUser => ({
  id: randomUUID(),
  linked: true,
  provider: "google",
  aal: "aal1",
  totpAt: null,
});

beforeAll(async () => {
  await seedCatalogue(db);
});

afterEach(() => {
  __setAnalyticsAdapterForTests(null);
});

describe("stripe webhook route", () => {
  it("rejects a bad signature and expired timestamps", async () => {
    const badRes = await postEvent('{"id":"evt_bad"}', "t=1,v1=deadbeef");
    expect(badRes.status).toBe(400);

    const body = JSON.stringify({ id: "evt_stale", type: "charge.refunded", data: { object: {} } });
    const staleRes = await postEvent(body, sign(body, "whsec_test_secret", -400));
    expect(staleRes.status).toBe(400);
  });

  it("returns 400 on malformed JSON with a valid signature", async () => {
    const badJson = "{invalid-json";
    const res = await postEvent(badJson, sign(badJson, "whsec_test_secret"));
    expect(res.status).toBe(400);
  });

  it("marks a pending sponsor order paid from a signed event, once, and acknowledges with the Stripe body", async () => {
    const session = linked();
    await callerAs(session).points.balance();
    const orderId = randomUUID();
    const sessionId = `cs_${orderId}`;
    await db.insert(orders).values({
      id: orderId,
      provider: "stripe",
      providerRef: sessionId,
      playerId: session.id,
      productKey: "sponsor_usd_2",
      amountMinor: 500,
      currency: "SGD",
    });

    const tracked: string[] = [];
    __setAnalyticsAdapterForTests({
      async capture(payload) {
        tracked.push(payload.event);
      },
      async getFeatureFlag() {
        return false;
      },
    });

    const body = JSON.stringify({
      id: `evt_${randomUUID()}`,
      type: "checkout.session.completed",
      data: {
        object: {
          id: sessionId,
          payment_status: "paid",
          amount_total: 500,
          currency: "sgd",
          metadata: { orderId, playerId: session.id, tier: "usd-2", productKey: "sponsor_usd_2" },
        },
      },
    });
    const signature = sign(body, "whsec_test_secret");

    const first = await postEvent(body, signature);
    expect(first.status).toBe(200);
    expect(await first.text()).toBe('{"received":true}');

    const replay = await postEvent(body, sign(body, "whsec_test_secret"));
    expect(replay.status).toBe(200);

    const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
    expect(order?.status).toBe("paid");
    const audits = await db
      .select()
      .from(orderStatusAudit)
      .where(eq(orderStatusAudit.orderId, orderId));
    expect(audits).toHaveLength(1);
    expect(tracked.filter((name) => name === "subscription_started")).toHaveLength(1);
  });
});
