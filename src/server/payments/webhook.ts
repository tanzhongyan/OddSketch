import { desc, eq, or, sql } from "drizzle-orm";
import { trackServer } from "~/server/analytics";
import { readRawBody } from "~/server/api/parse";
import { db } from "~/server/db";
import { webhookEvents } from "~/server/db/schema";
import { logError, logRequest, requestIdFrom } from "~/server/log";
import { getPaymentProvider } from "./index";
import type { NormalizedPaymentEvent, PaymentProvider } from "./types";

export type PaymentWebhookTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface HandlePaymentWebhookOptions {
  /** Domain work executed inside the idempotency Postgres transaction before commit. */
  onEvent?: (tx: PaymentWebhookTx, event: NormalizedPaymentEvent) => Promise<void>;
}

const ANALYTICS_EVENT_BY_TYPE = {
  "checkout.completed": "subscription_started",
  "subscription.cancelled": "subscription_cancelled",
  "payment.refunded": "payment_refunded",
  "payment.disputed": "payment_disputed",
} as const;

async function applyPostCommitEffects(
  event: NormalizedPaymentEvent,
  requestId: string,
): Promise<void> {
  if (event.type === "unhandled") return;
  if (event.type === "payment.disputed" && event.dispute !== "opened") return;
  const analyticsEvent = ANALYTICS_EVENT_BY_TYPE[event.type];
  try {
    const properties: Record<string, string | number | boolean> = {
      provider: event.provider,
    };
    if (event.amountMinor !== null) properties.amountMinor = event.amountMinor;
    if (event.currency !== null) properties.currency = event.currency;
    if (event.sessionId) properties.session = event.sessionId;

    await trackServer({
      event: analyticsEvent,
      distinctId: event.customerId ?? `${event.provider}:${event.eventId}`,
      properties,
      processPersonProfile: event.customerId !== null,
    });
  } catch (error) {
    logError({
      requestId,
      event: "webhook.post_commit_failed",
      provider: event.provider,
      eventId: event.eventId,
      error: error instanceof Error ? error.message : "post-commit error",
    });
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function extractStringMetadata(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

async function resolveDisputeMetadata(
  provider: PaymentProvider,
  event: NormalizedPaymentEvent,
): Promise<NormalizedPaymentEvent> {
  if (event.type !== "payment.disputed" || Object.keys(event.metadata).length > 0) {
    return event;
  }
  const obj =
    isRecord(event.payload.data) && isRecord(event.payload.data.object)
      ? event.payload.data.object
      : null;
  const paymentIntentId =
    obj && typeof obj.payment_intent === "string" && obj.payment_intent.length > 0
      ? obj.payment_intent
      : null;
  const chargeId =
    obj && typeof obj.charge === "string" && obj.charge.length > 0 ? obj.charge : null;

  let resolved: Record<string, string> = {};
  const refFilters = [
    ...(paymentIntentId
      ? [
          sql`${webhookEvents.payload}->'data'->'object'->>'payment_intent' = ${paymentIntentId}`,
          sql`${webhookEvents.payload}->'data'->'object'->>'id' = ${paymentIntentId}`,
        ]
      : []),
    ...(chargeId
      ? [
          sql`${webhookEvents.payload}->'data'->'object'->>'id' = ${chargeId}`,
          sql`${webhookEvents.payload}->'data'->'object'->>'latest_charge' = ${chargeId}`,
          sql`${webhookEvents.payload}->'data'->'object'->>'charge' = ${chargeId}`,
        ]
      : []),
  ];

  if (refFilters.length > 0) {
    const [prior] = await db
      .select({
        meta: sql<unknown>`${webhookEvents.payload}->'data'->'object'->'metadata'`,
      })
      .from(webhookEvents)
      .where(
        sql`${webhookEvents.provider} = ${event.provider}
          and ${webhookEvents.payload}->'data'->'object'->'metadata'->>'orderId' is not null
          and (${or(...refFilters)})`,
      )
      .orderBy(desc(webhookEvents.createdAt), desc(webhookEvents.id))
      .limit(1);
    resolved = extractStringMetadata(prior?.meta);
  }

  if (Object.keys(resolved).length === 0 && provider.resolveEventMetadata) {
    resolved = await provider.resolveEventMetadata(event);
  }

  if (Object.keys(resolved).length === 0) {
    return event;
  }
  return {
    ...event,
    metadata: resolved,
    payload: { ...event.payload, _resolvedMetadata: resolved },
  };
}

/**
 * Shared provider-agnostic webhook intake: validates provider and signature,
 * dedupes `(provider, eventId)` inside a Postgres transaction, executes any
 * transactional `onEvent` domain hook, marks the row `processed`, and runs
 * external telemetry strictly after commit.
 */
export async function handlePaymentWebhook(
  request: Request,
  providerName: string,
  options?: HandlePaymentWebhookOptions,
): Promise<Response> {
  const requestId = requestIdFrom(request.headers);
  const provider = getPaymentProvider(providerName);
  if (!provider) {
    return Response.json(
      { error: "Unknown payment provider", requestId },
      { status: 404, headers: { "x-request-id": requestId } },
    );
  }
  if (!provider.isConfigured()) {
    return Response.json(
      { error: "Webhooks are not configured", requestId },
      { status: 503, headers: { "x-request-id": requestId } },
    );
  }

  const rawBody = await readRawBody(request);
  if (rawBody instanceof Response) return rawBody;

  const verified = provider.verifyWebhook(rawBody, request.headers);
  if (!verified.ok) {
    logError({
      requestId,
      event: "webhook.rejected",
      provider: provider.name,
      status: verified.status,
      error: verified.reason,
    });
    return Response.json(
      { error: verified.reason, requestId },
      { status: verified.status, headers: { "x-request-id": requestId } },
    );
  }

  const event = await resolveDisputeMetadata(provider, verified.event);
  const isFirstDelivery = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(webhookEvents)
      .values({
        provider: event.provider,
        eventId: event.eventId,
        type: event.rawType,
        payload: event.payload,
        status: "received",
      })
      .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.eventId] })
      .returning({ id: webhookEvents.id });

    const row = inserted[0];
    if (!row) return false;

    if (options?.onEvent) {
      await options.onEvent(tx, event);
    }

    await tx.update(webhookEvents).set({ status: "processed" }).where(eq(webhookEvents.id, row.id));

    return true;
  });

  if (isFirstDelivery) {
    await applyPostCommitEffects(event, requestId);
  }

  logRequest({
    requestId,
    event: "webhook",
    provider: event.provider,
    eventType: event.type,
    deduped: !isFirstDelivery,
    status: 200,
  });

  return Response.json(
    { received: true, deduped: !isFirstDelivery },
    { headers: { "x-request-id": requestId } },
  );
}
