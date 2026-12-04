"use client";

import {
  checkDisplayName,
  DISPLAY_NAME_CHANGES_PER_DAY,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
} from "@repo/shared/contract";
import { Pencil } from "lucide-react";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { nameCheckMessage } from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { cn } from "~/shared/lib/utils";

export interface ChangeNamePanelProps {
  /** The prefix of the field, hint and error ids, unique on the page. */
  id: string;
  value: string;
  /** The refusal to show under the field, from the local check or the server. */
  error: string | null;
  pending: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

const smallButton = "min-h-11 px-4 text-xl";

/** The inline form: one labelled field, its rules, the error, and Save and Cancel. Escape cancels. */
export function ChangeNamePanel({
  id,
  value,
  error,
  pending,
  inputRef,
  onChange,
  onSave,
  onCancel,
}: ChangeNamePanelProps) {
  const inputId = `${id}-input`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <form
      aria-label="Change your name"
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) onSave();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <Label htmlFor={inputId} className="text-base font-bold">
        New name
      </Label>
      <Input
        ref={inputRef}
        id={inputId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={DISPLAY_NAME_MAX}
        autoComplete="nickname"
        spellCheck={false}
        enterKeyHint="done"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className="h-11 rounded-[10px_6px_10px_6px] border-[2.5px] border-border bg-card text-base"
      />
      <p id={hintId} className="m-0 text-sm text-muted-foreground">
        {DISPLAY_NAME_MIN} to {DISPLAY_NAME_MAX} letters, numbers, spaces, _ or -. You can change it{" "}
        {DISPLAY_NAME_CHANGES_PER_DAY} times a day.
      </p>
      {error ? (
        <p id={errorId} role="alert" className="m-0 text-sm font-bold text-error">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <CrayonButton type="submit" tone="daily" disabled={pending} className={smallButton}>
          {pending ? "Saving..." : "Save"}
        </CrayonButton>
        <CrayonButton
          type="button"
          tone="secondary"
          disabled={pending}
          onClick={onCancel}
          className={smallButton}
        >
          Cancel
        </CrayonButton>
      </div>
    </form>
  );
}

export interface ChangeNameProps {
  /** The name the room shows for this player now. */
  current: string;
  /** Saves a checked name; resolves to the refusal to show, or null once it is saved. */
  onSave: (name: string) => Promise<string | null>;
  className?: string;
}

/**
 * Change name on the player's own seat: a button that opens the inline form in place. The name is
 * checked here first, then by the server; focus returns to the button when the form closes.
 */
export function ChangeName({ current, onSave, className }: ChangeNameProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const focusOpener = useRef(false);

  useEffect(() => {
    if (open) {
      inputRef.current?.select();
    } else if (focusOpener.current) {
      focusOpener.current = false;
      openerRef.current?.focus();
    }
  }, [open]);

  const close = () => {
    focusOpener.current = true;
    setError(null);
    setOpen(false);
  };

  const save = async () => {
    const checked = checkDisplayName(value);
    if (!checked.ok) {
      setError(nameCheckMessage(checked));
      inputRef.current?.focus();
      return;
    }
    if (checked.name === current) {
      close();
      return;
    }
    setPending(true);
    setError(null);
    const refusal = await onSave(checked.name);
    setPending(false);
    if (refusal) {
      setError(refusal);
      inputRef.current?.focus();
      return;
    }
    setSaved(checked.name);
    close();
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {open ? (
        <ChangeNamePanel
          id={id}
          value={value}
          error={error}
          pending={pending}
          inputRef={inputRef}
          onChange={(next) => {
            setValue(next);
            setError(null);
          }}
          onSave={() => void save()}
          onCancel={close}
        />
      ) : (
        <CrayonButton
          ref={openerRef}
          tone="secondary"
          onClick={() => {
            setValue(current);
            setError(null);
            setSaved(null);
            setOpen(true);
          }}
          className="min-h-11 w-fit gap-1.5 px-3 text-lg"
        >
          <Pencil aria-hidden="true" className="size-4" />
          Change name
        </CrayonButton>
      )}
      <p role="status" className="sr-only">
        {saved ? `Your name is now ${saved}.` : ""}
      </p>
    </div>
  );
}
