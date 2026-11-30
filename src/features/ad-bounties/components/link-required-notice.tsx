import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

export interface LinkRequiredNoticeProps {
  message: string;
  /** Opens the link-account dialog. Without it the notice shows the message alone. */
  onLink?: () => void;
}

/** The one place a guest is told to save their account before drawing, voting or reporting. */
export function LinkRequiredNotice({ message, onLink }: LinkRequiredNoticeProps) {
  return (
    <StickerCard role="alert" variant="dashed" className="max-w-md gap-2 py-4">
      <h2 className="m-0 font-heading text-2xl">Save your bones first</h2>
      <p className="m-0">{message}</p>
      {onLink ? (
        <CrayonButton tone="draw" onClick={onLink} className="self-start">
          Link your account
        </CrayonButton>
      ) : null}
    </StickerCard>
  );
}
