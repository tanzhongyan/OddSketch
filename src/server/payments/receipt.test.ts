import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ getAuthUser: vi.fn() }));
vi.mock("~/server/auth/supabase-admin", () => ({ getAuthUser: auth.getAuthUser }));

import { __setEmailTransportForTests, type EmailMessage } from "~/server/email";
import { sendAdyenReceipt } from "./receipt";

const order = {
  id: "7d1c2f0e-3a4b-4c5d-8e6f-0123456789ab",
  playerId: "11111111-1111-4111-8111-111111111111",
  productKey: "sponsor_usd_2",
  amountMinor: 200,
  currency: "USD",
  createdAt: new Date("2026-12-02T10:00:00Z"),
};

describe("sendAdyenReceipt", () => {
  let sent: EmailMessage[];

  beforeEach(() => {
    sent = [];
    auth.getAuthUser.mockReset();
    __setEmailTransportForTests(async (message) => {
      sent.push(message);
      return { delivered: true, id: "re_1" };
    });
  });

  it("emails the buyer the item, amount, order id and date", async () => {
    auth.getAuthUser.mockResolvedValue({
      id: order.playerId,
      anonymous: false,
      email: "buyer@example.com",
    });
    await sendAdyenReceipt(order);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "buyer@example.com", subject: "Your OddSketch receipt" });
    expect(sent[0]?.text).toContain("USD 2.00");
    expect(sent[0]?.text).toContain(order.id);
    expect(sent[0]?.text).toContain("2026-12-02");
  });

  it("sends nothing when the account has no email, and does not throw", async () => {
    auth.getAuthUser.mockResolvedValue({ id: order.playerId, anonymous: false, email: null });
    await expect(sendAdyenReceipt(order)).resolves.toBeUndefined();
    expect(sent).toHaveLength(0);
  });

  it("swallows a send failure, so the payment still counts", async () => {
    auth.getAuthUser.mockResolvedValue({
      id: order.playerId,
      anonymous: false,
      email: "buyer@example.com",
    });
    __setEmailTransportForTests(async () => {
      throw new Error("Resend rejected the mail with status 500");
    });
    await expect(sendAdyenReceipt(order)).resolves.toBeUndefined();
  });
});

describe("sendAdyenReceipt branches", () => {
  let sent: EmailMessage[];
  let errors: Record<string, unknown>[];

  beforeEach(() => {
    sent = [];
    errors = [];
    auth.getAuthUser.mockReset();
    vi.spyOn(console, "error").mockImplementation((line: unknown) => {
      errors.push(JSON.parse(String(line)) as Record<string, unknown>);
    });
    __setEmailTransportForTests(async (message) => {
      sent.push(message);
      return { delivered: true, id: "re_2" };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs receipt_no_email when the account lookup returns no user at all", async () => {
    auth.getAuthUser.mockResolvedValue(null);
    await sendAdyenReceipt(order);
    expect(sent).toHaveLength(0);
    expect(errors).toEqual([
      expect.objectContaining({
        event: "payments.receipt_no_email",
        requestId: order.id,
      }),
    ]);
  });

  it("names the raw product key when the product is not in the catalogue", async () => {
    auth.getAuthUser.mockResolvedValue({ id: order.playerId, anonymous: false, email: "b@x.test" });
    await sendAdyenReceipt({ ...order, productKey: "retired_item" });
    expect(sent[0]?.text).toContain("Item: retired_item");
  });

  it("formats an amount under one unit with two decimals", async () => {
    auth.getAuthUser.mockResolvedValue({ id: order.playerId, anonymous: false, email: "b@x.test" });
    await sendAdyenReceipt({ ...order, amountMinor: 5 });
    expect(sent[0]?.text).toContain("Amount: USD 0.05");
  });

  it("logs receipt_failed with the message when the account lookup throws", async () => {
    auth.getAuthUser.mockRejectedValue(new Error("auth admin unavailable"));
    await expect(sendAdyenReceipt(order)).resolves.toBeUndefined();
    expect(errors).toEqual([
      expect.objectContaining({
        event: "payments.receipt_failed",
        error: "auth admin unavailable",
      }),
    ]);
  });

  it("logs 'unknown' when a non-Error value is thrown during send", async () => {
    auth.getAuthUser.mockResolvedValue({ id: order.playerId, anonymous: false, email: "b@x.test" });
    __setEmailTransportForTests(async () => {
      throw "network";
    });
    await expect(sendAdyenReceipt(order)).resolves.toBeUndefined();
    expect(errors).toEqual([
      expect.objectContaining({ event: "payments.receipt_failed", error: "unknown" }),
    ]);
  });
});
