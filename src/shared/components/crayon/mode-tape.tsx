import type { LucideIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "~/shared/lib/utils";
import { type Mode, modeFill, modeIcon } from "./mode";

/** Washi-tape label that names a mode, filled with the mode accent. */
export function ModeTape({
  mode,
  icon,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { mode: Mode; icon?: LucideIcon }) {
  const Icon = icon ?? modeIcon[mode];
  return (
    <span
      data-mode={mode}
      className={cn(
        "inline-flex shrink-0 -rotate-2 items-center gap-2 whitespace-nowrap rounded-[4px_12px_3px_10px/10px_3px_12px_4px] border-3 border-border pt-1.5 pr-4 pb-2 pl-3 font-heading text-[22px] leading-none shadow-[3px_3px_0_var(--color-shadow)] min-[700px]:text-[28px]",
        modeFill[mode],
        className,
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="size-[22px] shrink-0 min-[700px]:size-7" />
      {children}
    </span>
  );
}
