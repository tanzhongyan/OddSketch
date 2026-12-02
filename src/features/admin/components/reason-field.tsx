"use client";

import { useId } from "react";
import { Label } from "~/shared/components/ui/label";
import { Textarea } from "~/shared/components/ui/textarea";

export const REASON_MIN_CHARS = 10;
export const REASON_MAX_CHARS = 200;

export function isValidReason(value: string): boolean {
  const len = value.trim().length;
  return len >= REASON_MIN_CHARS && len <= REASON_MAX_CHARS;
}

export interface ReasonFieldProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  error?: string | null;
  disabled?: boolean;
}

/** Required free-text audit reason (10 to 200 characters) with a live counter. */
export function ReasonField({
  value,
  onChange,
  label = "Reason",
  placeholder = "Explain why this action is needed (at least 10 characters)",
  error = null,
  disabled = false,
}: ReasonFieldProps) {
  const id = useId();
  const hintId = useId();
  const errorId = useId();
  const trimmedLen = value.trim().length;
  const tooShort = trimmedLen > 0 && trimmedLen < REASON_MIN_CHARS;
  const tooLong = trimmedLen > REASON_MAX_CHARS;
  const inlineError =
    error ??
    (tooLong
      ? `At most ${REASON_MAX_CHARS} characters.`
      : tooShort
        ? `Enter at least ${REASON_MIN_CHARS} characters.`
        : null);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-sm font-bold">
          {label}
        </Label>
        <span
          id={hintId}
          className={
            tooLong
              ? "text-xs font-bold text-destructive"
              : "text-xs font-medium text-muted-foreground"
          }
        >
          {trimmedLen} / {REASON_MAX_CHARS}
        </span>
      </div>
      <Textarea
        id={id}
        value={value}
        maxLength={REASON_MAX_CHARS + 20}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={inlineError ? true : undefined}
        aria-describedby={inlineError ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-20 border-2 border-border bg-card text-base md:text-sm"
      />
      {inlineError ? (
        <p id={errorId} role="alert" className="m-0 text-xs font-bold text-destructive">
          {inlineError}
        </p>
      ) : (
        <p className="m-0 text-xs text-muted-foreground">
          Stored in the admin audit log ({REASON_MIN_CHARS}–{REASON_MAX_CHARS} characters).
        </p>
      )}
    </div>
  );
}
