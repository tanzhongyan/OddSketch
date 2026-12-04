import { describe, expect, it } from "vitest";
import {
  checkPartnerForm,
  EMPTY_PARTNER_FORM,
  PARTNER_FIELD_ORDER,
  type PartnerFormValues,
  serverFieldErrors,
} from "./form";

const TIMING_MESSAGE = "Pick when you would like to start.";

const filled: PartnerFormValues = {
  brand: "Grave Grounds Coffee",
  contactName: "Ada Lee",
  email: "ada@gravegrounds.example",
  website: "gravegrounds.example",
  idea: "Draw our ghost mug",
  timing: "month",
  consent: true,
  fax: "",
};

const withValues = (patch: Partial<PartnerFormValues>): PartnerFormValues => ({
  ...filled,
  ...patch,
});

describe("checkPartnerForm", () => {
  it("accepts a complete form and returns the values as typed", () => {
    const result = checkPartnerForm(filled);
    expect(result).toEqual({ ok: true, input: filled });
  });

  it("reports every required field when the form is empty, but not the optional website", () => {
    const result = checkPartnerForm(EMPTY_PARTNER_FORM);
    if (result.ok) throw new Error("expected the empty form to fail");
    expect(Object.keys(result.errors).sort()).toEqual(
      ["brand", "consent", "contactName", "email", "idea", "timing"].sort(),
    );
    expect(result.errors.brand).toBe("Enter your brand name.");
    expect(result.errors.contactName).toBe("Enter your name.");
    expect(result.errors.idea).toBe("Tell us what players should draw.");
    expect(result.errors.timing).toBe(TIMING_MESSAGE);
    expect(result.errors.consent).toBe("Tick the box so we can reply to you.");
  });

  it("treats a whitespace-only brand as missing", () => {
    const result = checkPartnerForm(withValues({ brand: "   " }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.brand).toBe("Enter your brand name.");
  });

  it("accepts a brand and a name at exactly 120 characters and refuses 121", () => {
    expect(checkPartnerForm(withValues({ brand: "b".repeat(120) })).ok).toBe(true);
    expect(checkPartnerForm(withValues({ contactName: "n".repeat(120) })).ok).toBe(true);

    const brand = checkPartnerForm(withValues({ brand: "b".repeat(121) }));
    const name = checkPartnerForm(withValues({ contactName: "n".repeat(121) }));
    if (brand.ok || name.ok) throw new Error("expected 121 characters to fail");
    expect(brand.errors.brand).toBe("Keep the brand name shorter.");
    expect(name.errors.contactName).toBe("Keep your name shorter.");
  });

  it("accepts an idea at exactly 500 characters and refuses 501", () => {
    expect(checkPartnerForm(withValues({ idea: "i".repeat(500) })).ok).toBe(true);
    const result = checkPartnerForm(withValues({ idea: "i".repeat(501) }));
    if (result.ok) throw new Error("expected 501 characters to fail");
    expect(result.errors.idea).toBe("Keep it under 500 characters.");
  });

  it("refuses an email that is not a work address, and an email over 254 characters", () => {
    for (const email of ["ada@", "not-an-email", ""]) {
      const result = checkPartnerForm(withValues({ email }));
      if (result.ok) throw new Error(`expected ${JSON.stringify(email)} to fail`);
      expect(result.errors.email).toBe("Enter a work email like you@brand.com.");
    }
    const long = `${"a".repeat(250)}@b.co`;
    expect(long.length).toBe(255);
    const result = checkPartnerForm(withValues({ email: long }));
    if (result.ok) throw new Error("expected a 255-character email to fail");
    expect(result.errors.email).toBe("Keep the email shorter.");
  });

  it("accepts a bare domain or an http(s) address as the website, and an empty website", () => {
    expect(checkPartnerForm(withValues({ website: "" })).ok).toBe(true);
    expect(checkPartnerForm(withValues({ website: "https://example.com/shop" })).ok).toBe(true);
    expect(checkPartnerForm(withValues({ website: "http://example.com" })).ok).toBe(true);
  });

  it("refuses a website that has no dotted host or uses another scheme", () => {
    for (const website of ["not a site", "localhost", "ftp://example.com", "https://"]) {
      const result = checkPartnerForm(withValues({ website }));
      if (result.ok) throw new Error(`expected ${website} to fail`);
      expect(result.errors.website).toBe("Enter a website like example.com.");
    }
  });

  it("refuses a website of 201 characters and accepts one of 200", () => {
    const at200 = `https://${"a".repeat(200 - "https://.com".length)}.com`;
    expect(at200.length).toBe(200);
    expect(checkPartnerForm(withValues({ website: at200 })).ok).toBe(true);

    const result = checkPartnerForm(withValues({ website: `${at200}x` }));
    if (result.ok) throw new Error("expected 201 characters to fail");
    expect(result.errors.website).toBe("Keep the website under 200 characters.");
  });

  it("maps an unknown timing to the timing message", () => {
    const result = checkPartnerForm(withValues({ timing: null }));
    if (result.ok) throw new Error("expected a null timing to fail");
    expect(result.errors.timing).toBe(TIMING_MESSAGE);
  });

  it("requires the consent box to be ticked", () => {
    const result = checkPartnerForm(withValues({ consent: false }));
    if (result.ok) throw new Error("expected an unticked box to fail");
    expect(result.errors.consent).toBe("Tick the box so we can reply to you.");
  });

  it("refuses a hidden trap field longer than 200 characters", () => {
    const result = checkPartnerForm(withValues({ fax: "x".repeat(201) }));
    if (result.ok) throw new Error("expected a long fax value to fail");
    expect(typeof result.errors.fax).toBe("string");
  });

  it("keeps only the first message for each field", () => {
    const result = checkPartnerForm(withValues({ brand: "", email: "bad" }));
    if (result.ok) throw new Error("expected failure");
    expect(Object.values(result.errors).every((message) => typeof message === "string")).toBe(true);
    expect(result.errors.brand).toBe("Enter your brand name.");
  });

  it("lists the form fields in the order focus should move through them", () => {
    expect(PARTNER_FIELD_ORDER).toEqual([
      "brand",
      "contactName",
      "email",
      "website",
      "idea",
      "timing",
      "consent",
    ]);
  });
});

describe("serverFieldErrors", () => {
  it("returns nothing for missing or non-object input", () => {
    expect(serverFieldErrors(undefined)).toEqual({});
    expect(serverFieldErrors(null)).toEqual({});
    expect(serverFieldErrors("brand")).toEqual({});
  });

  it("keeps the first string message for each known field", () => {
    expect(serverFieldErrors({ brand: ["Too long", "Second"], email: ["Bad email"] })).toEqual({
      brand: "Too long",
      email: "Bad email",
    });
  });

  it("swaps the timing message for the form's own wording", () => {
    expect(serverFieldErrors({ timing: ["Invalid enum value"] })).toEqual({
      timing: TIMING_MESSAGE,
    });
  });

  it("drops unknown fields, empty lists and non-string messages", () => {
    expect(
      serverFieldErrors({
        secretField: ["leak"],
        brand: [],
        idea: [42],
        contactName: "not a list",
        consent: ["Tick it"],
      }),
    ).toEqual({ consent: "Tick it" });
  });
});
