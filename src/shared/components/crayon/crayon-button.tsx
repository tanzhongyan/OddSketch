import type * as React from "react";
import { Button } from "~/shared/components/ui/button";
import { cn } from "~/shared/lib/utils";
import { focusOutline } from "./focus";
import { modeFill } from "./mode";

const toneClasses = {
  primary: "bg-primary text-primary-foreground hover:bg-primary",
  daily: `${modeFill.daily} hover:bg-mode-daily`,
  multiplayer: `${modeFill.multiplayer} hover:bg-mode-multiplayer`,
  draw: `${modeFill.draw} hover:bg-mode-draw`,
  secondary: "bg-card text-card-foreground hover:bg-card",
} as const;

const sizeClasses = {
  md: "min-h-12 px-[22px] text-2xl",
  lg: "min-h-15 px-7 text-[30px]",
} as const;

export type CrayonButtonTone = keyof typeof toneClasses;

export type CrayonButtonProps = Omit<React.ComponentProps<typeof Button>, "variant" | "size"> & {
  tone?: CrayonButtonTone;
  size?: keyof typeof sizeClasses;
};

/** The crayon look as classes, so a link can wear the same button. */
export function crayonButtonClassName(
  tone: CrayonButtonTone = "primary",
  size: keyof typeof sizeClasses = "md",
) {
  return cn(
    "h-auto gap-2 rounded-[14px_22px_12px_20px/20px_12px_22px_14px] border-3 border-border py-0.5 text-center font-heading leading-[1.1] font-normal shadow-[3px_4px_0_var(--color-shadow)] transition-[translate,rotate,box-shadow] duration-100",
    "hover:-translate-x-px hover:-translate-y-0.5 hover:-rotate-[0.6deg] hover:shadow-[4px_6px_0_var(--color-shadow)]",
    "active:not-aria-[haspopup]:translate-x-[3px] active:not-aria-[haspopup]:translate-y-1 active:not-aria-[haspopup]:rotate-0 active:shadow-none",
    "motion-reduce:transition-none motion-reduce:hover:translate-none motion-reduce:hover:rotate-none motion-reduce:active:not-aria-[haspopup]:translate-none",
    focusOutline,
    "disabled:border-dashed disabled:bg-secondary disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none",
    "data-disabled:cursor-not-allowed data-disabled:border-dashed data-disabled:bg-secondary data-disabled:text-muted-foreground data-disabled:opacity-100 data-disabled:shadow-none data-disabled:hover:translate-none data-disabled:hover:rotate-none data-disabled:active:translate-none",
    "[&_svg:not([class*='size-'])]:size-6",
    toneClasses[tone],
    sizeClasses[size],
  );
}

/**
 * The crayon action button: brush lettering on a token fill, a hover lift and
 * tilt, a press that collapses the shadow, and a dashed disabled state.
 */
export function CrayonButton({
  tone = "primary",
  size = "md",
  className,
  ...props
}: CrayonButtonProps) {
  return (
    <Button
      data-tone={tone}
      className={cn(crayonButtonClassName(tone, size), className)}
      {...props}
    />
  );
}
