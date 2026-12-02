import { handlePortWebhook } from "~/server/payments/port/webhook";

/**
 * Stripe webhook endpoint, kept alongside `/api/webhooks/payments/[provider]`. Both call the same
 * port handler (payments-one-port R3.1).
 */
export async function POST(request: Request) {
  return handlePortWebhook(request, "stripe");
}
