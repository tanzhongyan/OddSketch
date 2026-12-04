"use client";

import {
  PARTNER_IDEA_MAX,
  PARTNER_TIMINGS,
  type PartnerApplyField,
  type PartnerTiming,
} from "@repo/shared/contract";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Send } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Checkbox } from "~/shared/components/ui/checkbox";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { RadioGroup, RadioGroupItem } from "~/shared/components/ui/radio-group";
import { Textarea } from "~/shared/components/ui/textarea";
import { cn } from "~/shared/lib/utils";
import { useTRPC } from "~/trpc/react";
import { PARTNER_COPY, PARTNER_TIMING_LABELS } from "../copy";
import {
  checkPartnerForm,
  EMPTY_PARTNER_FORM,
  PARTNER_FIELD_ORDER,
  type PartnerFieldErrors,
  type PartnerFormValues,
  serverFieldErrors,
} from "../form";

const copy = PARTNER_COPY.form;
const fieldId = (field: PartnerApplyField) => `partner-${field}`;
const errorId = (field: PartnerApplyField) => `partner-${field}-error`;

export type PartnerFormStatus = "idle" | "sending" | "sent";

export interface PartnerFormViewProps {
  values: PartnerFormValues;
  errors: PartnerFieldErrors;
  status: PartnerFormStatus;
  /** A message about the whole form, such as a network failure. */
  formError?: string | null;
  /** False until the form hydrates, so an early click cannot send the fields in the URL. */
  ready?: boolean;
  onChange: <K extends keyof PartnerFormValues>(field: K, value: PartnerFormValues[K]) => void;
  onSubmit: () => void;
}

function FieldError({ field, errors }: { field: PartnerApplyField; errors: PartnerFieldErrors }) {
  const message = errors[field];
  if (!message) return null;
  return (
    <p id={errorId(field)} className="m-0 text-sm font-bold text-destructive">
      {message}
    </p>
  );
}

const describedBy = (field: PartnerApplyField, errors: PartnerFieldErrors, hint?: string) =>
  [hint, errors[field] ? errorId(field) : null].filter(Boolean).join(" ") || undefined;

const inputClass = "h-11 border-2 border-border bg-card text-base md:text-base";

function TextField({
  field,
  label,
  values,
  errors,
  onChange,
  type = "text",
  autoComplete,
  hint,
  required = true,
  maxLength,
}: {
  field: "brand" | "contactName" | "email" | "website";
  label: string;
  values: PartnerFormValues;
  errors: PartnerFieldErrors;
  onChange: PartnerFormViewProps["onChange"];
  type?: "text" | "email" | "url";
  autoComplete: string;
  hint?: string;
  required?: boolean;
  maxLength: number;
}) {
  const hintId = hint ? `${fieldId(field)}-hint` : undefined;
  return (
    <div data-field={field} className="flex flex-col gap-1.5">
      <Label htmlFor={fieldId(field)} className="text-base font-bold">
        {label}
      </Label>
      {hint ? (
        <p id={hintId} className="m-0 text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <Input
        id={fieldId(field)}
        name={field}
        type={type}
        value={values[field]}
        autoComplete={autoComplete}
        required={required}
        aria-required={required || undefined}
        maxLength={maxLength}
        aria-invalid={errors[field] ? true : undefined}
        aria-describedby={describedBy(field, errors, hintId)}
        onChange={(event) => onChange(field, event.target.value)}
        className={inputClass}
      />
      <FieldError field={field} errors={errors} />
    </div>
  );
}

/** The application form, or the thank-you once it is sent. Pure: state comes from props. */
export function PartnerFormView({
  values,
  errors,
  status,
  formError = null,
  ready = true,
  onChange,
  onSubmit,
}: PartnerFormViewProps) {
  const thanksRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (status === "sent") thanksRef.current?.focus();
  }, [status]);

  if (status === "sent") {
    return (
      <StickerCard role="status" className="gap-3 py-6">
        <CheckCircle2 aria-hidden="true" className="size-9 text-success" />
        <h3
          ref={thanksRef}
          tabIndex={-1}
          className="m-0 font-heading text-3xl leading-tight outline-none"
        >
          {PARTNER_COPY.thanks.title}
        </h3>
        <p className="m-0 max-w-prose text-lg text-pretty">{PARTNER_COPY.thanks.body}</p>
      </StickerCard>
    );
  }

  const sending = status === "sending";
  const hasErrors = Object.values(errors).some(Boolean);
  const ideaHintId = `${fieldId("idea")}-hint`;
  const ideaCountId = `${fieldId("idea")}-count`;
  const timingLabelId = `${fieldId("timing")}-label`;

  return (
    <StickerCard className="gap-5 py-6 min-[700px]:px-6">
      <form
        noValidate
        aria-describedby={hasErrors || formError ? "partner-form-error" : undefined}
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSubmit();
        }}
        className="flex flex-col gap-5"
      >
        {hasErrors || formError ? (
          <p
            id="partner-form-error"
            role="alert"
            className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-base font-bold text-destructive"
          >
            {formError ?? copy.fixErrors}
          </p>
        ) : null}

        <div className="grid gap-5 min-[700px]:grid-cols-2">
          <TextField
            field="brand"
            label={copy.brand}
            autoComplete="organization"
            maxLength={120}
            values={values}
            errors={errors}
            onChange={onChange}
          />
          <TextField
            field="contactName"
            label={copy.contactName}
            autoComplete="name"
            maxLength={120}
            values={values}
            errors={errors}
            onChange={onChange}
          />
          <TextField
            field="email"
            label={copy.email}
            type="email"
            autoComplete="email"
            maxLength={254}
            values={values}
            errors={errors}
            onChange={onChange}
          />
          <TextField
            field="website"
            label={copy.website}
            type="url"
            autoComplete="url"
            hint={copy.websiteHint}
            required={false}
            maxLength={200}
            values={values}
            errors={errors}
            onChange={onChange}
          />
        </div>

        <div data-field="idea" className="flex flex-col gap-1.5">
          <Label htmlFor={fieldId("idea")} className="text-base font-bold">
            {copy.idea}
          </Label>
          <p id={ideaHintId} className="m-0 text-sm text-muted-foreground">
            {copy.ideaHint}
          </p>
          <Textarea
            id={fieldId("idea")}
            name="idea"
            value={values.idea}
            required
            aria-required
            rows={4}
            maxLength={PARTNER_IDEA_MAX}
            aria-invalid={errors.idea ? true : undefined}
            aria-describedby={describedBy("idea", errors, `${ideaHintId} ${ideaCountId}`)}
            onChange={(event) => onChange("idea", event.target.value)}
            className="min-h-28 border-2 border-border bg-card text-base md:text-base"
          />
          <p id={ideaCountId} className="m-0 self-end text-sm text-muted-foreground">
            {values.idea.length} / {PARTNER_IDEA_MAX}
          </p>
          <FieldError field="idea" errors={errors} />
        </div>

        <fieldset data-field="timing" className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend id={timingLabelId} className="mb-1.5 p-0 text-base font-bold">
            {copy.timing}
          </legend>
          <RadioGroup
            aria-labelledby={timingLabelId}
            aria-describedby={errors.timing ? errorId("timing") : undefined}
            aria-invalid={errors.timing ? true : undefined}
            value={values.timing}
            onValueChange={(value) => onChange("timing", value as PartnerTiming)}
            className="flex flex-col gap-3 min-[700px]:flex-row min-[700px]:gap-6"
          >
            {PARTNER_TIMINGS.map((timing, index) => {
              const id = index === 0 ? fieldId("timing") : `${fieldId("timing")}-${timing}`;
              return (
                <div key={timing} className="flex min-h-11 items-center gap-2.5">
                  <RadioGroupItem
                    id={id}
                    value={timing}
                    className="size-5 border-2 border-border"
                  />
                  <Label htmlFor={id} className="text-base">
                    {PARTNER_TIMING_LABELS[timing]}
                  </Label>
                </div>
              );
            })}
          </RadioGroup>
          <FieldError field="timing" errors={errors} />
        </fieldset>

        <div data-field="consent" className="flex flex-col gap-1.5">
          <div className="flex items-start gap-3">
            <Checkbox
              id={fieldId("consent")}
              checked={values.consent}
              aria-required
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? errorId("consent") : undefined}
              onCheckedChange={(checked) => onChange("consent", checked === true)}
              className="mt-0.5"
            />
            <Label htmlFor={fieldId("consent")} className="block text-base leading-snug">
              {copy.consentBefore}{" "}
              <Link
                href="/privacy"
                className="font-bold text-brand-purple-ink underline underline-offset-2"
              >
                {copy.consentLink}
              </Link>
              .
            </Label>
          </div>
          <FieldError field="consent" errors={errors} />
        </div>

        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <Label htmlFor={fieldId("fax")}>{copy.trap}</Label>
          <Input
            id={fieldId("fax")}
            name="fax"
            tabIndex={-1}
            autoComplete="off"
            value={values.fax}
            onChange={(event) => onChange("fax", event.target.value)}
          />
        </div>

        <CrayonButton
          type="submit"
          tone="draw"
          disabled={sending || !ready}
          focusableWhenDisabled
          className={cn("self-start", sending && "opacity-80")}
        >
          <Send aria-hidden="true" />
          {sending ? copy.sending : copy.send}
        </CrayonButton>
      </form>
    </StickerCard>
  );
}

/** Moves focus to the first field with an error. */
function focusFirstError(errors: PartnerFieldErrors) {
  const first = PARTNER_FIELD_ORDER.find((field) => errors[field]);
  if (!first) return;
  const control = document.querySelector<HTMLElement>(
    `[data-field="${first}"] :is([role="radio"], [role="checkbox"], input:not([aria-hidden="true"]), textarea)`,
  );
  control?.focus();
}

/** The connected form: checks fields with the shared schema, then calls `partners.submit`. */
export function PartnerForm() {
  const trpc = useTRPC();
  const [values, setValues] = useState<PartnerFormValues>(EMPTY_PARTNER_FORM);
  const [errors, setErrors] = useState<PartnerFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const submit = useMutation(
    trpc.partners.submit.mutationOptions({
      onError: (error) => {
        const fields = serverFieldErrors(error.data?.zodError?.fieldErrors);
        if (Object.values(fields).some(Boolean)) {
          setErrors(fields);
          focusFirstError(fields);
          return;
        }
        const code = error.data?.code;
        setFormError(
          code === "TOO_MANY_REQUESTS"
            ? copy.limited
            : error.data?.appCode === "feature_disabled"
              ? copy.closed
              : copy.failed,
        );
      },
    }),
  );

  const status: PartnerFormStatus = submit.isSuccess
    ? "sent"
    : submit.isPending
      ? "sending"
      : "idle";

  return (
    <PartnerFormView
      values={values}
      errors={errors}
      status={status}
      formError={formError}
      ready={ready}
      onChange={(field, value) => {
        setValues((prev) => ({ ...prev, [field]: value }));
        if (errors[field as PartnerApplyField]) {
          setErrors((prev) => ({ ...prev, [field]: undefined }));
        }
      }}
      onSubmit={() => {
        if (submit.isPending) return;
        setFormError(null);
        const checked = checkPartnerForm(values);
        if (!checked.ok) {
          setErrors(checked.errors);
          focusFirstError(checked.errors);
          return;
        }
        setErrors({});
        submit.mutate(checked.input);
      }}
    />
  );
}
