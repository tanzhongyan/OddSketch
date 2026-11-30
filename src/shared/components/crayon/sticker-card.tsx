import type * as React from "react";
import { Card } from "~/shared/components/ui/card";
import { cn } from "~/shared/lib/utils";

const variantClasses = {
  sticker: "bg-card",
  panel: "bg-secondary",
  dashed: "border-dashed bg-secondary",
} as const;

export type StickerCardVariant = keyof typeof variantClasses;

/**
 * A hand-cut paper card: 3 px outline, uneven corners and a hard offset shadow.
 * `panel` is the alternate fill; `dashed` marks house cards and notes.
 */
export function StickerCard({
  variant = "sticker",
  className,
  ...props
}: React.ComponentProps<typeof Card> & { variant?: StickerCardVariant }) {
  return (
    <Card
      data-variant={variant}
      className={cn(
        "rounded-[18px_24px_16px_22px/22px_16px_24px_18px] border-3 border-border px-4 text-base text-card-foreground shadow-[4px_5px_0_var(--color-shadow)] ring-0",
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
