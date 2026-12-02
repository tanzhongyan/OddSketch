import { cn } from "~/shared/lib/utils";
import type { ReferenceImage } from "../types";

export interface ReferencePictureProps {
  image: ReferenceImage | null;
  /** `large` fills its container at 4:3; `thumb` is a 64 px compact preview on phones. */
  size?: "large" | "thumb";
  className?: string;
}

/** Decorative crayon "?" doodle shown when a Request has no reference picture. */
function MissingPictureFrame() {
  return (
    <div
      aria-hidden="true"
      className="flex size-full flex-col items-center justify-center gap-1 bg-secondary text-muted-foreground"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 120 90"
        className="h-3/4 w-3/4 max-w-[140px]"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect
          x="10"
          y="10"
          width="100"
          height="70"
          rx="10"
          strokeWidth="3.5"
          strokeDasharray="8 6"
          className="stroke-border/60"
        />
        <path
          d="M48 34 C48 24 72 23 72 35 C72 44 60 45 60 54"
          strokeWidth="5.5"
          className="stroke-foreground"
        />
        <circle cx="60" cy="65" r="3.5" className="fill-foreground stroke-none" />
      </svg>
    </div>
  );
}

/**
 * The reference picture for a Doodle Request, always at 4:3 on a hand-cut paper frame.
 * Requests without a picture keep the exact same 4:3 frame with a decorative crayon "?",
 * so cards and draw screens never shift layout.
 */
export function ReferencePicture({ image, size = "large", className }: ReferencePictureProps) {
  return (
    <div
      data-reference-picture={image ? "image" : "empty"}
      className={cn(
        "relative aspect-[4/3] overflow-hidden border-3 border-border bg-card shadow-[3px_4px_0_var(--color-shadow)]",
        size === "thumb"
          ? "w-16 shrink-0 rounded-[6px_8px_6px_8px] border-2 shadow-[2px_2px_0_var(--color-shadow)]"
          : "w-full rounded-[10px_14px_12px_10px/12px_10px_14px_10px]",
        className,
      )}
    >
      {image ? (
        // biome-ignore lint/performance/noImgElement: first-party served reference art (/requests/* or /api/requests/[id]/reference)
        <img
          src={image.url}
          alt={image.alt}
          width={640}
          height={480}
          className="block size-full object-cover"
        />
      ) : (
        <MissingPictureFrame />
      )}
    </div>
  );
}
