import { Heart } from "lucide-react";
import { cn } from "~/shared/lib/utils";

export interface HeartPipsProps {
  hearts: number;
  max: number;
  className?: string;
}

/** Hearts as filled and outlined icons, with the count in text for assistive tech. */
export function HeartPips({ hearts, max, className }: HeartPipsProps) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      <span className="sr-only">
        {hearts} of {max} hearts
      </span>
      {Array.from({ length: max }, (_, i) => (
        <Heart
          // Pips never reorder, so the position is the identity.
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length list
          key={i}
          aria-hidden="true"
          className={cn(
            "size-4",
            i < hearts ? "fill-destructive text-destructive" : "text-muted-foreground",
          )}
        />
      ))}
    </span>
  );
}
