"use client";

import { track } from "@repo/shared/analytics";
import { useMutation } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { type ReactElement, useRef, useState } from "react";
import { toast } from "sonner";
import { Chip } from "~/shared/components/crayon/chip";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/shared/components/ui/dialog";
import { Label } from "~/shared/components/ui/label";
import { Textarea } from "~/shared/components/ui/textarea";
import { useTRPC } from "~/trpc/react";

type FeedbackKind = "idea" | "bug" | "praise";

const FEEDBACK_OPTIONS: ReadonlyArray<{ value: FeedbackKind; label: string }> = [
  { value: "bug", label: "Bug" },
  { value: "idea", label: "Idea" },
  { value: "praise", label: "Praise" },
];

function formatFeedbackError(error: { data?: { code?: string } | null }): string {
  switch (error.data?.code) {
    case "UNAUTHORIZED":
      return "We could not reach your session. Reload the page and try again.";
    case "TOO_MANY_REQUESTS":
      return "You have sent several feedback notes recently. Wait a minute and try again.";
    case "BAD_REQUEST":
      return "Check that your message is between 1 and 2000 characters and try again.";
    default:
      return "We could not save your feedback right now. Please try again in a moment.";
  }
}

/** The feedback modal backed by `feedback.submit`, opened by the given trigger element. */
export function FeedbackDialog({ trigger }: { trigger: ReactElement }) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [body, setBody] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const trpc = useTRPC();
  const submit = useMutation(
    trpc.feedback.submit.mutationOptions({
      onSuccess: () => {
        void track({ event: "feedback_submitted", properties: { kind } });
        setBody("");
        setOpen(false);
        toast.success("Thanks for your feedback");
      },
      onError: () => {
        textareaRef.current?.focus();
      },
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        submit.reset();
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent className="border-3 border-border">
        <DialogHeader>
          <DialogTitle className="font-heading text-3xl font-normal">Send feedback</DialogTitle>
          <DialogDescription>
            Tell us about a bug, an idea or something you liked on this page.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!body.trim()) return;
            submit.mutate({ kind, body: body.trim(), page: pathname });
          }}
        >
          <fieldset className="flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-sm leading-none font-bold">Kind</legend>
            <div className="flex flex-wrap gap-2">
              {FEEDBACK_OPTIONS.map((option) => (
                <Chip
                  key={option.value}
                  selected={kind === option.value}
                  onSelectedChange={() => setKind(option.value)}
                >
                  {option.label}
                </Chip>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="feedback-body" className="font-bold">
              Message
            </Label>
            <Textarea
              ref={textareaRef}
              id="feedback-body"
              required
              maxLength={2000}
              placeholder="What worked well or felt confusing?"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              aria-invalid={submit.isError}
              aria-describedby={submit.isError ? "feedback-error" : undefined}
            />
          </div>
          {submit.isError ? (
            <p id="feedback-error" role="alert" className="text-sm font-bold text-error">
              {formatFeedbackError(submit.error)}
            </p>
          ) : null}
          <DialogFooter>
            <CrayonButton type="submit" disabled={submit.isPending || !body.trim()}>
              {submit.isPending ? "Sending..." : "Send"}
            </CrayonButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
