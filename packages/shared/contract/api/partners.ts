import { z } from "zod";
import { timestampSchema, userIdSchema } from "../ids";
import { uuidSchema } from "./common";

export const PARTNER_TIMINGS = ["asap", "month", "later"] as const;
export const partnerTimingSchema = z.enum(PARTNER_TIMINGS);
export type PartnerTiming = z.infer<typeof partnerTimingSchema>;

export const PARTNER_STATUSES = ["new", "contacted", "approved", "declined", "archived"] as const;
export const partnerStatusSchema = z.enum(PARTNER_STATUSES);
export type PartnerStatus = z.infer<typeof partnerStatusSchema>;

export const PARTNER_BRAND_MAX = 120;
export const PARTNER_NAME_MAX = 120;
export const PARTNER_EMAIL_MAX = 254;
export const PARTNER_WEBSITE_MAX = 200;
export const PARTNER_IDEA_MAX = 500;
export const PARTNER_NOTE_MAX = 1000;
/** Submissions one address may send in a day. */
export const PARTNER_APPLY_DAILY_MAX = 3;

const requiredText = (max: number, empty: string, long: string) =>
  z.string().trim().min(1, empty).max(max, long);

/** Adds `https://` to a bare domain, then accepts only an http(s) address with a dotted host. */
const websiteSchema = z
  .string()
  .trim()
  .max(PARTNER_WEBSITE_MAX, `Keep the website under ${PARTNER_WEBSITE_MAX} characters.`)
  .transform((value, ctx) => {
    if (value === "") return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
    try {
      const url = new URL(withScheme);
      if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".")) {
        return url.toString();
      }
    } catch {
      // Reported below.
    }
    ctx.addIssue({ code: "custom", message: "Enter a website like example.com." });
    return z.NEVER;
  });

/**
 * `partners.submit` input. `fax` is a hidden field people never see; a filled one is dropped
 * without a row and without saying why.
 */
export const partnerApplyInputSchema = z.strictObject({
  brand: requiredText(PARTNER_BRAND_MAX, "Enter your brand name.", "Keep the brand name shorter."),
  contactName: requiredText(PARTNER_NAME_MAX, "Enter your name.", "Keep your name shorter."),
  email: z
    .string()
    .trim()
    .max(PARTNER_EMAIL_MAX, "Keep the email shorter.")
    .pipe(z.email("Enter a work email like you@brand.com.")),
  website: websiteSchema,
  idea: requiredText(
    PARTNER_IDEA_MAX,
    "Tell us what players should draw.",
    `Keep it under ${PARTNER_IDEA_MAX} characters.`,
  ),
  timing: partnerTimingSchema,
  consent: z.literal(true, "Tick the box so we can reply to you."),
  fax: z.string().max(200),
});
export type PartnerApplyInput = z.input<typeof partnerApplyInputSchema>;
export type PartnerApplyField = keyof PartnerApplyInput;

/** One `partner_applications` row as staff see it. */
export const partnerApplicationSchema = z.strictObject({
  id: uuidSchema,
  brand: z.string(),
  contactName: z.string(),
  email: z.string(),
  website: z.string().nullable(),
  idea: z.string(),
  timing: partnerTimingSchema,
  status: partnerStatusSchema,
  adminNote: z.string().nullable(),
  handledBy: userIdSchema.nullable(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type PartnerApplication = z.infer<typeof partnerApplicationSchema>;
