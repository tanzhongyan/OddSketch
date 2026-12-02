export type CheckoutStatus = "pending" | "paid" | "failed";

export const CHECKOUT_POLL_MS = 2000;
/** Polls before the page stops waiting: about a minute. */
export const CHECKOUT_POLL_MAX = 30;

/** Milliseconds to the next `sponsor.checkoutStatus` read, or false when the answer is final. */
export function nextPollMs(status: CheckoutStatus | undefined, polls: number): number | false {
  if (status === "paid" || status === "failed") return false;
  return polls >= CHECKOUT_POLL_MAX ? false : CHECKOUT_POLL_MS;
}

export type CheckoutBanner = "none" | "checking" | "paid" | "failed" | "unconfirmed";

/**
 * What the sponsor page says about the return from checkout. "paid" comes only from the server's
 * answer for the Checkout session, never from the query string.
 */
export function checkoutBanner(input: {
  sessionId: string | null;
  status: CheckoutStatus | undefined;
  errored: boolean;
  polls: number;
}): CheckoutBanner {
  if (!input.sessionId) return "none";
  if (input.status === "paid") return "paid";
  if (input.status === "failed") return "failed";
  if (input.errored || input.polls >= CHECKOUT_POLL_MAX) return "unconfirmed";
  return "checking";
}
