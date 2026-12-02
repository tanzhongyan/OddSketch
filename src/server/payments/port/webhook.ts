import { and, eq } from "drizzle-orm";
import { trackServer } from "~/server/analytics";
import { readRawBody } from "~/server/api/parse";
import { db } from "~/server/db";
import { webhookEvents } from "~/server/db/schema";
import { logError, logRequest, requestIdFrom } from "~/server/log";
import { sendAdyenReceipt } from "../receipt";
import { applyPortEvent } from "./apply";
import { createDbOrderStore } from "./db-store";
import { entitlementHook, getOrderProvider, KNOWN_PROVIDER_NAMES } from "./registry";
import type { OrderPaymentProvider, PortEvent } from "./types";

const ANALYTICS_EVENT_BY_TYPE = {
  "checkout.completed": "subscription_started",
  "payment.refunded": "payment_refunded",
  "payment.disputed": "payment_disputed",
} as const;

async function applyPostCommitEffects(provider: OrderPaymentProvider, event: PortEvent) {
  const analyticsEvent =
    event.type in ANALYTICS_EVENT_BY_TYPE
      ? ANALYTICS_EVENT_BY_TYPE[event.type as keyof typeof ANALYTICS_EVENT_BY_TYPE]
      : null;
  if (analyticsEvent) {
    try {
      await trackServer({
        event: analyticsEvent,
        distinctId: `${event.provider}:${event.eventId}`,
        properties: {
          provider: event.provider,
          ...(event.amountMinor !== undefined ? { amountMinor: event.amountMinor } : {}),
          ...(event.currency ? { currency: event.currency } : {}),
        },
        processPersonProfile: false,
      });
    } catch (error) {
      logError({
        requestId: event.eventId,
        event: "webhook.post_commit_failed",
        provider: event.provider,
        eventId: event.eventId,
        error: error instanceof Error ? error.message : "post-commit error",
      });
    }
  }

  // Adyen sends no receipt of its own, so the server emails one once an order is paid.
  if (provider.name === "adyen" && event.type === "checkout.completed") {
    const store = createDbOrderStore(db);
    const order = event.orderId
      ? await store.findById(event.orderId)
      : event.providerRef
        ? await store.findByRef(provider.name, event.providerRef)
        : null;
    if (order) await sendAdyenReceipt(order);
  }
}

/**
 * The one webhook path for every provider (payments-one-port R3). It verifies the raw body first,
 * records each event, applies it in its own transaction, and marks the row processed. An event
 * that fails to apply answers 500, so the provider retries it.
 */
export async function handlePortWebhook(request: Request, providerName: string): Promise<Response> {
  const requestId = requestIdFrom(request.headers);
  const headers = { "x-request-id": requestId };
  if (!(KNOWN_PROVIDER_NAMES as readonly string[]).includes(providerName)) {
    return Response.json(
      { error: "Unknown payment provider", requestId },
      { status: 404, headers },
    );
  }
  const provider = getOrderProvider(providerName);
  if (!provider?.isConfigured()) {
    return Response.json(
      { error: "Webhooks are not configured", requestId },
      { status: 503, headers },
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
      { status: verified.status, headers },
    );
  }

  const store = createDbOrderStore(db);
  try {
    for (const event of verified.events) {
      event.orderId ??= (await provider.resolveOrderId?.(event)) ?? null;
      const [inserted] = await db
        .insert(webhookEvents)
        .values({
          provider: event.provider,
          eventId: event.eventId,
          type: event.rawType,
          payload: event.payload,
          orderId: event.orderId,
          status: "received",
        })
        .onConflictDoNothing({ target: [webhookEvents.provider, webhookEvents.eventId] })
        .returning({ id: webhookEvents.id });

      let rowId = inserted?.id;
      if (rowId === undefined) {
        // A redelivery. A row already processed changes nothing; one still received is applied again.
        const [existing] = await db
          .select({ id: webhookEvents.id, status: webhookEvents.status })
          .from(webhookEvents)
          .where(
            and(
              eq(webhookEvents.provider, event.provider),
              eq(webhookEvents.eventId, event.eventId),
            ),
          );
        if (!existing) throw new Error(`webhook event row missing for ${event.eventId}`);
        if (existing.status === "processed") continue;
        rowId = existing.id;
      }

      const result = await applyPortEvent(
        { store, hooks: entitlementHook, now: () => new Date() },
        event,
      );
      await db
        .update(webhookEvents)
        .set({ status: "processed" })
        .where(eq(webhookEvents.id, rowId));
      if (result === "unknown_order") {
        // Kept as 200 so the provider does not retry; logged so a paid event for no order is visible.
        logError({
          requestId,
          event: "webhook.unknown_order",
          provider: provider.name,
          eventId: event.eventId,
          type: event.type,
          error: "no matching order for this event",
        });
      }
      if (result === "applied") {
        try {
          await applyPostCommitEffects(provider, event);
        } catch (error) {
          // The event is already applied and marked processed, so a retry would only skip it. Answer 200.
          logError({
            requestId,
            event: "webhook.post_commit_failed",
            provider: provider.name,
            eventId: event.eventId,
            error: error instanceof Error ? error.message : "post-commit error",
          });
        }
      }
    }
  } catch (error) {
    logError({
      requestId,
      event: "webhook.apply_failed",
      provider: provider.name,
      error: error instanceof Error ? error.message : "unknown",
    });
    return Response.json(
      { error: "Could not apply the event", requestId },
      { status: 500, headers },
    );
  }

  logRequest({ requestId, event: "webhook", provider: provider.name, status: 200 });
  const ack = provider.webhookAck;
  return new Response(ack, {
    status: 200,
    headers: {
      ...headers,
      "content-type": ack.startsWith("{") ? "application/json" : "text/plain",
    },
  });
}
