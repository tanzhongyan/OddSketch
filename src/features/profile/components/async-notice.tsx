import { CrayonButton } from "~/shared/components/crayon/crayon-button";

/** A plain error line with a Retry button, for one region of the profile. */
export function RegionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="m-0">{message}</p>
      <CrayonButton tone="daily" onClick={onRetry} className="min-h-11 text-xl">
        Retry
      </CrayonButton>
    </div>
  );
}
