import type * as React from "react";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { focusOutline } from "./focus";

export type ChipProps = Omit<
  React.ComponentProps<typeof Button>,
  "variant" | "size" | "onClick" | "aria-pressed"
> & {
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
};

/** A toggle chip: an uneven pill that turns brand purple when selected. */
export function Chip({ selected, onSelectedChange, className, ...props }: ChipProps) {
  return (
    <Button
      aria-pressed={selected}
      onClick={() => onSelectedChange(!selected)}
      className={cn(
        "h-auto min-h-11 gap-1.5 rounded-[20px_8px_18px_10px/10px_18px_8px_20px] border-[2.5px] border-border bg-card px-3.5 text-base font-bold text-foreground transition-[translate,rotate] duration-100 min-[700px]:text-sm",
        "hover:-translate-y-0.5 hover:-rotate-1 hover:bg-card",
        "motion-reduce:transition-none motion-reduce:hover:translate-none motion-reduce:hover:rotate-none",
        "aria-pressed:bg-brand-purple aria-pressed:text-brand-purple-foreground aria-pressed:hover:bg-brand-purple dark:aria-pressed:drop-shadow-[0_0_5px_var(--color-brand-purple)]",
        focusOutline,
        className,
      )}
      {...props}
    />
  );
}
