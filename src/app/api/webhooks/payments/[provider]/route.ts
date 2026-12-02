import { handlePortWebhook } from "~/server/payments/port/webhook";

/** Provider-agnostic payment webhook route. Every provider goes through the same port handler. */
export async function POST(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  return handlePortWebhook(request, provider);
}
