import { getAuthUser } from "~/server/auth/supabase-admin";
import { sendEmail } from "~/server/email";
import { logError } from "~/server/log";
import type { OrderRecord } from "./port/types";
import { PRODUCTS } from "./products";

export type ReceiptOrder = Pick<
  OrderRecord,
  "id" | "playerId" | "productKey" | "amountMinor" | "currency" | "createdAt"
>;

/**
 * Emails the buyer a receipt after an Adyen order becomes paid (payments-one-port R8). The payment
 * already counts, so a missing email or a failed send is logged and never thrown.
 */
export async function sendAdyenReceipt(order: ReceiptOrder): Promise<void> {
  try {
    const user = await getAuthUser(order.playerId);
    if (!user?.email) {
      logError({
        requestId: order.id,
        event: "payments.receipt_no_email",
        error: "buyer account has no email",
      });
      return;
    }
    const product = PRODUCTS[order.productKey as keyof typeof PRODUCTS];
    const item = product?.name ?? order.productKey;
    // shortcut: assumes 2-decimal currencies; use Intl.NumberFormat when a non-SGD product is added
    const amount = `${order.currency} ${(order.amountMinor / 100).toFixed(2)}`;
    const date = order.createdAt.toISOString().slice(0, 10);
    const lines = [
      "Thanks for your purchase.",
      `Item: ${item}`,
      `Amount: ${amount}`,
      `Order: ${order.id}`,
      `Date: ${date}`,
    ];
    await sendEmail({
      to: user.email,
      subject: "Your OddSketch receipt",
      text: lines.join("\n"),
      html: lines.map((line) => `<p>${line}</p>`).join(""),
    });
  } catch (error) {
    logError({
      requestId: order.id,
      event: "payments.receipt_failed",
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}
