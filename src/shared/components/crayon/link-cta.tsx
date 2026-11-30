"use client";

import { useState } from "react";
import { cn } from "~/shared/lib/utils";
import { CrayonButton } from "./crayon-button";
import { StickerCard } from "./sticker-card";

export type LinkProviderName = "google" | "discord";
export type LinkResult = { ok: true } | { ok: false; message: string };

const PROVIDERS: { id: LinkProviderName; label: string }[] = [
  { id: "google", label: "Google" },
  { id: "discord", label: "Discord" },
];

export interface LinkCtaViewProps {
  /** The provider whose sign-in is under way, or null. */
  pending: LinkProviderName | null;
  error: string | null;
  onLink: (provider: LinkProviderName) => void;
  /** Extra line under the intro, for example what a guest cannot keep. */
  note?: string;
  headingLevel?: 2 | 3;
  className?: string;
}

/** The "Save your bones" card: link a Google or Discord account to the guest id. */
export function LinkCtaView({
  pending,
  error,
  onLink,
  note,
  headingLevel = 2,
  className,
}: LinkCtaViewProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <StickerCard variant="dashed" className={cn("gap-3 py-4", className)}>
      <Heading className="m-0 font-heading text-3xl">Save your bones</Heading>
      <p className="m-0 text-pretty">
        Link an account to keep your points, cosmetics and streak on any device.
      </p>
      {note ? <p className="m-0 text-pretty text-muted-foreground">{note}</p> : null}
      <div className="flex flex-wrap gap-3">
        {PROVIDERS.map(({ id, label }) => (
          <CrayonButton
            key={id}
            tone="draw"
            disabled={pending !== null}
            onClick={() => onLink(id)}
            aria-label={`Link ${label}`}
          >
            {pending === id ? "Opening..." : label}
          </CrayonButton>
        ))}
      </div>
      {error ? (
        <p role="alert" className="m-0 text-error">
          {error}
        </p>
      ) : null}
    </StickerCard>
  );
}

/** `LinkCtaView` wired to a link function such as `linkProvider` from the auth feature. */
export function LinkCta({
  link,
  onLinked,
  ...rest
}: Omit<LinkCtaViewProps, "pending" | "error" | "onLink"> & {
  link: (provider: LinkProviderName) => Promise<LinkResult>;
  onLinked?: () => void;
}) {
  const [pending, setPending] = useState<LinkProviderName | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (provider: LinkProviderName) => {
    setPending(provider);
    setError(null);
    const result = await link(provider);
    setPending(null);
    if (result.ok) onLinked?.();
    else setError("Could not link that account. Try again in a moment.");
  };

  return <LinkCtaView {...rest} pending={pending} error={error} onLink={start} />;
}
