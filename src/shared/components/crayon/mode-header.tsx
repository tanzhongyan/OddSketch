import Link from "next/link";
import type * as React from "react";
import { cn } from "~/shared/lib/utils";
import { focusOutline } from "./focus";
import type { Mode } from "./mode";
import { ModeTape } from "./mode-tape";

export interface ModeHeaderProps {
  mode: Mode;
  title: string;
  line: React.ReactNode;
  backHref: string;
  backLabel: string;
  className?: string;
  /** Optional control drawn just before the back link. */
  extra?: React.ReactNode;
}

/** First row of a mode screen: the mode tape, one short line and a link back. */
export function ModeHeader({
  mode,
  title,
  line,
  backHref,
  backLabel,
  className,
  extra,
}: ModeHeaderProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 px-3 pt-2 pb-0.5 min-[700px]:flex-nowrap min-[700px]:gap-4 min-[700px]:px-6 min-[700px]:pt-3 min-[700px]:pb-1",
        className,
      )}
    >
      <h1 className="m-0 shrink-0">
        <ModeTape mode={mode}>{title}</ModeTape>
      </h1>
      <p className="order-last m-0 min-w-0 basis-full text-base text-pretty wrap-break-word text-muted-foreground min-[700px]:order-none min-[700px]:truncate min-[700px]:flex-1 min-[700px]:basis-auto">
        {line}
      </p>
      {extra}
      <Link
        href={backHref}
        className={cn(
          "ml-auto inline-flex min-h-11 shrink-0 items-center px-1 text-base font-bold text-brand-purple-ink underline decoration-wavy underline-offset-4 min-[700px]:px-2.5 min-[700px]:text-[15px]",
          focusOutline,
        )}
      >
        {backLabel}
      </Link>
    </div>
  );
}
