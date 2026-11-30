import Link from "next/link";
import type * as React from "react";
import { buttonVariants } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { type CrayonButtonTone, crayonButtonClassName } from "./crayon-button";
import { focusOutline } from "./focus";

export type CrayonLinkProps = React.ComponentProps<typeof Link> & {
  /** `button` looks like a CrayonButton; `text` is the wavy purple link used inside copy. */
  look?: "button" | "text";
  tone?: CrayonButtonTone;
  size?: "md" | "lg";
};

/** A Next link in the crayon style: a navigation target that looks like a button or like text. */
export function CrayonLink({
  look = "text",
  tone = "primary",
  size = "md",
  className,
  ...props
}: CrayonLinkProps) {
  return (
    <Link
      className={cn(
        look === "button"
          ? [buttonVariants(), crayonButtonClassName(tone, size)]
          : [
              "inline-flex min-h-11 w-fit items-center font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4",
              focusOutline,
            ],
        className,
      )}
      {...props}
    />
  );
}
