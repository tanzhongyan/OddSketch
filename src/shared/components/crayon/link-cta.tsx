import type { ReactNode } from "react";
import { cn } from "~/shared/lib/utils";
import { CrayonButton } from "./crayon-button";
import { StickerCard } from "./sticker-card";

export type LinkProviderName = "google";

const PROVIDER_LABEL: Record<LinkProviderName, string> = { google: "Google" };
const PROVIDERS = Object.keys(PROVIDER_LABEL) as LinkProviderName[];

export interface LinkCtaViewProps {
  /** The provider whose sign-in is under way, or null. */
  pending: LinkProviderName | null;
  error: string | null;
  /** Set after a link attempt found that the identity already has a player. */
  conflict: LinkProviderName | null;
  onLink: (provider: LinkProviderName) => void;
  onSwitch: () => void;
  onStay: () => void;
  /** Extra line under the intro, for example why this action needs a linked account. */
  note?: string;
  /** Shown under the provider buttons, for example the email sign-in. */
  belowProviders?: ReactNode;
  headingLevel?: 2 | 3;
  /** `card` is a dashed sticker card; `compact` sits inside a panel that has its own card. */
  density?: "card" | "compact";
  className?: string;
}

/** The "Save your bones" sign-in body that every sign-in prompt shares. */
export function LinkCtaView({
  pending,
  error,
  conflict,
  onLink,
  onSwitch,
  onStay,
  note,
  belowProviders,
  headingLevel = 2,
  density = "card",
  className,
}: LinkCtaViewProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const compact = density === "compact";
  const body = (
    <>
      <Heading
        tabIndex={-1}
        className={cn("m-0 font-heading outline-none", compact ? "text-[26px]" : "text-3xl")}
      >
        Save your bones
      </Heading>
      <p className="m-0 text-pretty">
        Link an account to keep your points, cosmetics and streak on any device.
      </p>
      {note ? <p className="m-0 text-pretty text-muted-foreground">{note}</p> : null}
      {conflict ? (
        <>
          <p className="m-0 font-bold text-pretty">
            That {PROVIDER_LABEL[conflict]} account already has a player.
          </p>
          <p className="m-0 text-pretty text-muted-foreground">
            Your guest points, items and digs move to that player. Days that player already dug keep
            their own dig.
          </p>
          <div className="flex flex-wrap gap-3">
            <CrayonButton tone="draw" disabled={pending !== null} onClick={onSwitch}>
              {pending ? `Opening ${PROVIDER_LABEL[pending]}...` : "Switch to that player"}
            </CrayonButton>
            <CrayonButton tone="secondary" disabled={pending !== null} onClick={onStay}>
              Stay a guest
            </CrayonButton>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-3">
          {PROVIDERS.map((id) => (
            <CrayonButton
              key={id}
              tone="draw"
              disabled={pending !== null}
              onClick={() => onLink(id)}
              className={cn(compact && "flex-1")}
            >
              {pending === id ? (
                `Opening ${PROVIDER_LABEL[id]}...`
              ) : (
                <>
                  <span className="sr-only">Sign in with </span>
                  {PROVIDER_LABEL[id]}
                </>
              )}
            </CrayonButton>
          ))}
        </div>
      )}
      {conflict ? null : belowProviders}
      {error ? (
        <p role="alert" className="m-0 font-bold text-error">
          {error}
        </p>
      ) : null}
    </>
  );

  if (compact) {
    return <div className={cn("flex flex-col gap-3", className)}>{body}</div>;
  }
  return (
    <StickerCard variant="dashed" className={cn("gap-3 py-4", className)}>
      {body}
    </StickerCard>
  );
}
