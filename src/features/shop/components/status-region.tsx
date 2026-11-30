"use client";

import { useState } from "react";
import { useAnnouncement } from "~/shared/components/crayon/use-announcement";

/** A polite live region for state changes: bought, equipped, error. Render `region` once. */
export function useStatusRegion() {
  const [message, setMessage] = useState<string | null>(null);
  const spoken = useAnnouncement(message, 400);
  return {
    announce: (text: string) => setMessage(text),
    region: (
      <div role="status" aria-live="polite" className="sr-only">
        {spoken}
      </div>
    ),
  };
}
