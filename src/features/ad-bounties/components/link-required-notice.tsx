"use client";

import { useSignIn } from "~/features/auth";
import { LinkCtaView } from "~/shared/components/crayon/link-cta";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

/** The message-only notice for a screen with no sign-in of its own, such as the admin queue. */
export function LinkRequiredNotice({ message }: { message: string }) {
  return (
    <StickerCard role="alert" variant="dashed" className="max-w-md gap-2 py-4">
      <h2 className="m-0 font-heading text-2xl">Save your bones first</h2>
      <p className="m-0">{message}</p>
    </StickerCard>
  );
}

/** The shared sign-in body for a guest who tried to draw or vote, with why it needs an account. */
export function LinkPrompt({ note }: { note: string }) {
  const signIn = useSignIn();
  return <LinkCtaView {...signIn} note={note} className="max-w-md" />;
}
