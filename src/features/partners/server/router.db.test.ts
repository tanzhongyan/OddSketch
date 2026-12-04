import { randomUUID } from "node:crypto";
import type { PartnerApplyInput } from "@repo/shared/contract";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

const flags = vi.hoisted(() => ({ partner_form: true }));
vi.mock("~/features/shop/server", () => ({
  currentFlags: async () => ({
    cosmetics_shop: true,
    sponsor_page: true,
    password_login: false,
    partner_form: flags.partner_form,
  }),
}));

import { appRouter } from "~/server/api/root";
import { createCallerFactory } from "~/server/api/trpc";
import { db } from "~/server/db";
import { partnerApplications } from "~/server/db/schema";
import { PARTNER_REPEAT_WINDOW_MS } from "./router";

afterEach(() => {
  flags.partner_form = true;
  vi.useRealTimers();
});

/** A caller with no session from one address, so each test owns its rate-limit bucket. */
const visitor = (ip = randomUUID()) =>
  createCallerFactory(appRouter)({
    db,
    session: null,
    ownerId: null,
    requestId: "test",
    headers: new Headers({ "x-forwarded-for": ip }),
  });

const application = (overrides: Partial<PartnerApplyInput> = {}): PartnerApplyInput => ({
  brand: `Brand ${randomUUID().slice(0, 8)}`,
  contactName: "Ada Lee",
  email: `ada-${randomUUID().slice(0, 8)}@brand.example`,
  website: "brand.example",
  idea: "Draw our logo",
  timing: "asap",
  consent: true,
  fax: "",
  ...overrides,
});

const rowsFor = (brand: string) =>
  db.select().from(partnerApplications).where(eq(partnerApplications.brand, brand));

describe("partners.submit", () => {
  it("stores a trimmed application with no sign-in", async () => {
    const input = application({
      brand: `  Cocoa Ghost ${randomUUID().slice(0, 8)}  `,
      idea: "  Draw our mascot at the beach  ",
    });
    await expect(visitor().partners.submit(input)).resolves.toEqual({ ok: true });

    const [row] = await rowsFor(input.brand.trim());
    expect(row).toMatchObject({
      brand: input.brand.trim(),
      contactName: "Ada Lee",
      email: input.email,
      website: "https://brand.example/",
      idea: "Draw our mascot at the beach",
      timing: "asap",
      status: "new",
      adminNote: null,
    });
  });

  it("stores no website when it is left empty", async () => {
    const input = application({ website: "" });
    await visitor().partners.submit(input);
    const [row] = await rowsFor(input.brand);
    expect(row?.website).toBeNull();
  });

  it("rejects wrong types, a missing consent and an idea past 500 characters", async () => {
    const caller = visitor();
    const bad: unknown[] = [
      { ...application(), consent: false },
      { ...application(), consent: "true" },
      { ...application(), timing: "tomorrow" },
      { ...application(), idea: "a".repeat(501) },
      { ...application(), email: "not-an-email" },
      { ...application(), brand: "   " },
      { ...application(), website: "javascript:alert(1)" },
      { ...application(), extra: 1 },
    ];
    for (const input of bad) {
      await expect(caller.partners.submit(input as PartnerApplyInput)).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
    }
  });

  it("answers a filled honeypot like a success and stores nothing", async () => {
    const input = application({ fax: "+1 555 0100" });
    await expect(visitor().partners.submit(input)).resolves.toEqual({ ok: true });
    expect(await rowsFor(input.brand)).toHaveLength(0);
  });

  it("answers an exact repeat within 24 hours as a success without a second row", async () => {
    const input = application();
    await visitor().partners.submit(input);
    await visitor().partners.submit({ ...input, email: input.email.toUpperCase(), idea: "Again" });
    expect(await rowsFor(input.brand)).toHaveLength(1);
  });

  it("stores the same email and brand again after 24 hours", async () => {
    const input = application();
    await visitor().partners.submit(input);
    await db
      .update(partnerApplications)
      .set({ createdAt: new Date(Date.now() - PARTNER_REPEAT_WINDOW_MS - 60_000) })
      .where(eq(partnerApplications.brand, input.brand));
    await visitor().partners.submit(input);
    expect(await rowsFor(input.brand)).toHaveLength(2);
  });

  it("allows 3 submissions an address a day, signed in or not", async () => {
    vi.useFakeTimers({ now: new Date(), toFake: ["Date"] });
    const ip = randomUUID();
    const caller = visitor(ip);
    for (let i = 0; i < 3; i++) await caller.partners.submit(application());
    await expect(caller.partners.submit(application())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });

    const signedIn = createCallerFactory(appRouter)({
      db,
      session: { id: randomUUID(), linked: true, provider: null, aal: "aal1", totpAt: null },
      ownerId: null,
      requestId: "test",
      headers: new Headers({ "x-forwarded-for": ip }),
    });
    await expect(signedIn.partners.submit(application())).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
    });
    await expect(visitor().partners.submit(application())).resolves.toEqual({ ok: true });
  });

  it("refuses with feature_disabled while partner_form is off", async () => {
    flags.partner_form = false;
    const input = application();
    const error = await visitor()
      .partners.submit(input)
      .then(
        () => null,
        (e: unknown) => e as { code?: string; cause?: { appCode?: string } },
      );
    expect(error).toMatchObject({ code: "NOT_FOUND" });
    expect(error?.cause?.appCode).toBe("feature_disabled");
    expect(await rowsFor(input.brand)).toHaveLength(0);
  });
});
