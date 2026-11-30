import { Coins } from "lucide-react";
import { cn } from "~/shared/lib/utils";

/** The points balance. `null` reads "..." while it loads. */
export function BalancePill({
  balance,
  className,
}: {
  balance: number | null;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "m-0 inline-flex min-h-11 items-center gap-2 rounded-[16px_8px_14px_10px/10px_14px_8px_16px] border-3 border-border bg-primary px-4 font-heading text-2xl text-primary-foreground shadow-[3px_3px_0_var(--color-shadow)]",
        className,
      )}
    >
      <Coins aria-hidden="true" className="size-6" />
      <span className="sr-only">Points balance:</span>
      <span data-testid="balance">{balance === null ? "..." : balance.toLocaleString("en")}</span>
      <span aria-hidden="true" className="text-lg">
        pts
      </span>
    </p>
  );
}
