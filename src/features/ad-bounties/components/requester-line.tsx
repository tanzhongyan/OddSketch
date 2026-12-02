import { focusOutline } from "~/shared/components/crayon/focus";
import { cn } from "~/shared/lib/utils";

export interface RequesterLineProps {
  name: string | null;
  /** The requester's page. It opens in a new tab. */
  link?: string | null;
  className?: string;
}

/** "Requested by <name>", with the name as an outside link when the Request has one. */
export function RequesterLine({ name, link, className }: RequesterLineProps) {
  if (!name) return null;
  return (
    <p className={cn("m-0 text-sm text-muted-foreground", className)}>
      Requested by{" "}
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4",
            focusOutline,
          )}
        >
          {name}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <span className="font-bold text-foreground">{name}</span>
      )}
    </p>
  );
}
