"use client";

import type { CrayonButtonTone } from "~/shared/components/crayon/crayon-button";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

export interface RouteErrorProps {
  title: string;
  message?: string;
  tone?: CrayonButtonTone;
  reset: () => void;
}

/** The body of a route `error.tsx`: a sticker card with a retry. Keeps every segment consistent. */
export function RouteError({
  title,
  message = "Check your connection, then try again.",
  tone = "primary",
  reset,
}: RouteErrorProps) {
  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-12">
      <StickerCard role="alert" className="gap-3 py-4">
        <h1 className="m-0 font-heading text-3xl">{title}</h1>
        <p className="m-0">{message}</p>
        <CrayonButton tone={tone} onClick={() => reset()} className="self-start">
          Try again
        </CrayonButton>
      </StickerCard>
    </main>
  );
}
