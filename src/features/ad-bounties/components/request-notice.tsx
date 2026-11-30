import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { cn } from "~/shared/lib/utils";

export interface RequestNoticeProps {
  title: string;
  message: string;
  /** `status` for loading and empty states, `alert` (default) for errors. */
  role?: "alert" | "status";
  onRetry?: () => void;
  back?: { href: string; label: string };
  className?: string;
}

/** One card for every dead end on a Request screen: an error, an empty list or a closed phase. */
export function RequestNotice({
  title,
  message,
  role = "alert",
  onRetry,
  back,
  className,
}: RequestNoticeProps) {
  return (
    <StickerCard role={role} variant="dashed" className={cn("max-w-md gap-2 py-4", className)}>
      <h2 className="m-0 font-heading text-2xl">{title}</h2>
      <p className="m-0 wrap-break-word">{message}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {onRetry ? (
          <CrayonButton tone="draw" onClick={onRetry}>
            Try again
          </CrayonButton>
        ) : null}
        {back ? <CrayonLink href={back.href}>{back.label}</CrayonLink> : null}
      </div>
    </StickerCard>
  );
}
