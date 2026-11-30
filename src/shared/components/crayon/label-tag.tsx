import type * as React from "react";
import { cn } from "~/shared/lib/utils";

const tiltClasses = {
  left: "-rotate-1",
  right: "rotate-1",
  none: "",
} as const;

/** The light label used by mode signs, room tags and the dig tag. */
export function LabelTag({
  tilt = "left",
  className,
  ...props
}: React.ComponentProps<"div"> & { tilt?: keyof typeof tiltClasses }) {
  return (
    <div
      className={cn(
        "relative w-fit max-w-full rounded-[6px_12px_6px_12px] border-[2.5px] border-border bg-card px-3 py-2 text-foreground shadow-[2px_3px_0_var(--color-shadow)]",
        tiltClasses[tilt],
        className,
      )}
      {...props}
    />
  );
}
