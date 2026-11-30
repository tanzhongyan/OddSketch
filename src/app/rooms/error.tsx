"use client";

import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

export default function RoomsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-md flex-col px-4 py-12">
      <StickerCard role="alert" className="gap-3 py-4">
        <h1 className="m-0 font-heading text-3xl">Ghost Rooms did not load</h1>
        <p className="m-0">Check your connection, then try again.</p>
        <CrayonButton tone="multiplayer" onClick={() => reset()} className="self-start">
          Try again
        </CrayonButton>
      </StickerCard>
    </main>
  );
}
