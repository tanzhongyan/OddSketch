import { guessText } from "~/shared/components/crayon/submit-state";
import { cn } from "~/shared/lib/utils";

/** Answers already used this match. They cannot be drawn again. */
export function TombstoneList({
  tombstones,
  className,
}: {
  tombstones: readonly string[];
  className?: string;
}) {
  return (
    <section aria-label="Used answers" className={cn("flex flex-col gap-1.5", className)}>
      <h3 className="m-0 font-heading text-xl">Tombstones</h3>
      {tombstones.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">Nothing buried yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {tombstones.map((label) => (
            <li
              key={label}
              className="rounded-t-full border-2 border-border bg-secondary px-2.5 pt-1 pb-0.5 text-sm"
            >
              <span aria-hidden="true">✝ </span>
              {guessText(label)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
