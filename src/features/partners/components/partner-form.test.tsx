import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PARTNER_COPY } from "../copy";
import { checkPartnerForm, EMPTY_PARTNER_FORM, type PartnerFormValues } from "../form";
import { PartnerFormView, type PartnerFormViewProps } from "./partner-form";
import { PartnerPage } from "./partner-page";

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

const base: PartnerFormViewProps = {
  values: EMPTY_PARTNER_FORM,
  errors: {},
  status: "idle",
  onChange: () => {},
  onSubmit: () => {},
};

const render = (props: Partial<PartnerFormViewProps> = {}) =>
  renderToStaticMarkup(<PartnerFormView {...base} {...props} />);
const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("PartnerFormView", () => {
  it("labels every field and marks the required ones", () => {
    const html = render();
    for (const field of ["brand", "contactName", "email", "website", "idea"]) {
      expect(html).toContain(`for="partner-${field}"`);
      expect(html).toContain(`id="partner-${field}"`);
    }
    expect(html).toMatch(/id="partner-brand"[^>]*required=""/);
    expect(html).not.toMatch(/id="partner-website"[^>]*required=""/);
    expect(text(html)).toContain(PARTNER_COPY.form.timing);
    expect(text(html)).toContain("As soon as possible");
    expect(text(html)).toContain("Within a month");
    expect(html).toContain('href="/privacy"');
    expect(text(html)).toContain("0 / 500");
    expect(html).not.toContain('role="alert"');
    expect(text(html)).toContain(PARTNER_COPY.form.send);
  });

  it("hides the trap field from people and keyboards", () => {
    const html = render();
    expect(html).toMatch(/aria-hidden="true"[^>]*><label[^>]*for="partner-fax"/);
    expect(html).toMatch(/id="partner-fax"[^>]*tabindex="-1"|tabindex="-1"[^>]*id="partner-fax"/);
  });

  it("ties each error to its field and announces a summary", () => {
    const checked = checkPartnerForm(EMPTY_PARTNER_FORM);
    if (checked.ok) throw new Error("expected errors");
    const html = render({ errors: checked.errors });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain(PARTNER_COPY.form.fixErrors);
    for (const field of ["brand", "contactName", "email", "idea", "timing", "consent"]) {
      expect(html).toContain(`id="partner-${field}-error"`);
    }
    expect(html).toMatch(/aria-describedby="partner-brand-error"/);
    expect(html).toMatch(
      /id="partner-brand"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="partner-brand"/,
    );
    expect(text(html)).toContain("Enter your brand name.");
    expect(text(html)).toContain("Pick when you would like to start.");
    expect(text(html)).toContain("Tick the box so we can reply to you.");
    expect(html).not.toContain('id="partner-website-error"');
  });

  it("shows a form-level message such as the daily limit", () => {
    const html = render({ values: filled, formError: PARTNER_COPY.form.limited });
    expect(html).toContain('role="alert"');
    expect(text(html)).toContain(PARTNER_COPY.form.limited);
  });

  it("disables the button while sending", () => {
    const html = render({ values: filled, status: "sending" });
    expect(html).toMatch(/type="submit"[^>]*(disabled|aria-disabled="true")/);
    expect(text(html)).toContain(PARTNER_COPY.form.sending);
  });

  it("replaces the form with the thank-you once sent", () => {
    const html = render({ values: filled, status: "sent" });
    expect(html).toContain('role="status"');
    expect(text(html)).toContain(PARTNER_COPY.thanks.title);
    expect(text(html)).toContain(PARTNER_COPY.thanks.body);
    expect(html).not.toContain("<form");
  });
});

describe("checkPartnerForm", () => {
  it("accepts a filled form and keeps the values to send", () => {
    expect(checkPartnerForm(filled)).toEqual({ ok: true, input: filled });
  });

  it("rejects a bad website and a long idea with plain sentences", () => {
    const checked = checkPartnerForm({ ...filled, website: "not a site", idea: "a".repeat(501) });
    expect(checked).toEqual({
      ok: false,
      errors: {
        website: "Enter a website like example.com.",
        idea: "Keep it under 500 characters.",
      },
    });
  });
});

describe("PartnerPage", () => {
  it("shows the offer, 3 examples and 3 steps, and the email when the form is off", () => {
    const html = renderToStaticMarkup(<PartnerPage formOpen={false} email="team@example.com" />);
    const body = text(html);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(body).toContain(PARTNER_COPY.headline);
    for (const item of [
      ...PARTNER_COPY.gets.points,
      ...PARTNER_COPY.examples.items,
      ...PARTNER_COPY.how.steps.map((step) => step.title),
    ]) {
      expect(body).toContain(item);
    }
    expect(html).toContain('href="mailto:team@example.com?subject=Doodle%20Request%20partnership"');
    expect(body).toContain("team@example.com");
    expect(html).not.toContain("<form");
  });
});
