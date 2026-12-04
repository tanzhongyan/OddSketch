"use client";

import {
  checkDisplayName,
  DISPLAY_NAME_CHANGES_PER_DAY,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  type DisplayNameCheck,
} from "@repo/shared/contract";
import { type ComponentProps, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/shared/components/ui/dialog";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";

const REASON_TEXT: Record<Exclude<DisplayNameCheck, { ok: true }>["reason"], string> = {
  length: `Use ${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters.`,
  characters: "Use letters, numbers, spaces, _ or - only.",
  blocked: "Pick a friendlier name.",
};

const INPUT_ID = "display-name";
const HINT_ID = "display-name-hint";
const ERROR_ID = "display-name-error";

export interface EditNamePanelProps {
  value: string;
  /** The refusal to show under the field, from the local check or the server. */
  error: string | null;
  pending: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

/** The form: one labelled field, its rules, the error and Save and Cancel. */
export function EditNamePanel({
  value,
  error,
  pending,
  onChange,
  onSave,
  onCancel,
}: EditNamePanelProps) {
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) onSave();
      }}
    >
      <DialogTitle className="m-0 font-heading text-3xl leading-tight font-normal">
        Edit name
      </DialogTitle>
      <DialogDescription className="m-0 text-base text-muted-foreground">
        Other players see this name in rooms and on boards.
      </DialogDescription>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={INPUT_ID} className="text-base font-bold">
          Display name
        </Label>
        <Input
          id={INPUT_ID}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="nickname"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${HINT_ID} ${ERROR_ID}` : HINT_ID}
          className="h-11 rounded-[10px_14px_9px_12px] border-2 border-border bg-card text-lg"
        />
        <p id={HINT_ID} className="m-0 text-sm text-muted-foreground">
          {DISPLAY_NAME_MIN} to {DISPLAY_NAME_MAX} letters, numbers, spaces, _ or -. You can change
          it {DISPLAY_NAME_CHANGES_PER_DAY} times a day.
        </p>
        {error ? (
          <p id={ERROR_ID} role="alert" className="m-0 font-bold text-error">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <CrayonButton type="button" tone="secondary" onClick={onCancel} disabled={pending}>
          Cancel
        </CrayonButton>
        <CrayonButton type="submit" tone="daily" disabled={pending}>
          {pending ? "Saving..." : "Save"}
        </CrayonButton>
      </div>
    </form>
  );
}

export interface EditNameDialogProps {
  open: boolean;
  currentName: string;
  pending: boolean;
  /** The server's refusal of the last save, if any. */
  serverError: string | null;
  /** Called with the checked name; the dialog stays open until the caller closes it. */
  onSave: (name: string) => void;
  onClose: () => void;
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
}

type EditNameFormProps = Omit<EditNameDialogProps, "open" | "finalFocus">;

/** The panel with its own draft, made fresh each time the dialog opens. */
function EditNameForm({ currentName, pending, serverError, onSave, onClose }: EditNameFormProps) {
  const [value, setValue] = useState(currentName);
  const [localError, setLocalError] = useState<string | null>(null);
  const [edited, setEdited] = useState(false);
  return (
    <EditNamePanel
      value={value}
      error={localError ?? (edited ? null : serverError)}
      pending={pending}
      onChange={(next) => {
        setValue(next);
        setLocalError(null);
        setEdited(true);
      }}
      onSave={() => {
        const checked = checkDisplayName(value);
        if (!checked.ok) {
          setLocalError(REASON_TEXT[checked.reason]);
          return;
        }
        if (checked.name === currentName) {
          onClose();
          return;
        }
        setEdited(false);
        onSave(checked.name);
      }}
      onCancel={onClose}
    />
  );
}

/** Edit name in the shared dialog. The name is checked here first, then by the server. */
export function EditNameDialog({ open, finalFocus, ...form }: EditNameDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !form.pending) form.onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        finalFocus={finalFocus}
        className="gap-3 rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border bg-card p-5 text-base text-card-foreground shadow-[4px_5px_0_var(--color-shadow)] ring-0 sm:max-w-md"
      >
        <EditNameForm {...form} />
      </DialogContent>
    </Dialog>
  );
}
