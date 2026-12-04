import {
  type PartnerApplyField,
  type PartnerApplyInput,
  type PartnerTiming,
  partnerApplyInputSchema,
} from "@repo/shared/contract";

export interface PartnerFormValues {
  brand: string;
  contactName: string;
  email: string;
  website: string;
  idea: string;
  timing: PartnerTiming | null;
  consent: boolean;
  fax: string;
}

export type PartnerFieldErrors = Partial<Record<PartnerApplyField, string>>;

export const EMPTY_PARTNER_FORM: PartnerFormValues = {
  brand: "",
  contactName: "",
  email: "",
  website: "",
  idea: "",
  timing: null,
  consent: false,
  fax: "",
};

const TIMING_MISSING = "Pick when you would like to start.";

/** Checks the form with the server's schema and keeps the first message for each field. */
export function checkPartnerForm(
  values: PartnerFormValues,
): { ok: true; input: PartnerApplyInput } | { ok: false; errors: PartnerFieldErrors } {
  const parsed = partnerApplyInputSchema.safeParse(values);
  if (parsed.success) return { ok: true, input: values as PartnerApplyInput };
  const errors: PartnerFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as PartnerApplyField | undefined;
    if (!field || errors[field]) continue;
    errors[field] = field === "timing" ? TIMING_MISSING : issue.message;
  }
  return { ok: false, errors };
}

/** The field messages in a tRPC error's flattened zod data, if any. */
export function serverFieldErrors(fieldErrors: unknown): PartnerFieldErrors {
  if (!fieldErrors || typeof fieldErrors !== "object") return {};
  const errors: PartnerFieldErrors = {};
  for (const [field, messages] of Object.entries(fieldErrors)) {
    const first = Array.isArray(messages) ? messages[0] : undefined;
    if (typeof first === "string" && field in EMPTY_PARTNER_FORM) {
      errors[field as PartnerApplyField] = field === "timing" ? TIMING_MISSING : first;
    }
  }
  return errors;
}

/** Field order, so focus moves to the first field with an error. */
export const PARTNER_FIELD_ORDER: readonly PartnerApplyField[] = [
  "brand",
  "contactName",
  "email",
  "website",
  "idea",
  "timing",
  "consent",
];
