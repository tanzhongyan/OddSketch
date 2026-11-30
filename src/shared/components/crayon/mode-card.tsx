import type * as React from "react";
import { cn } from "~/shared/lib/utils";
import { CrayonLink } from "./crayon-link";
import type { Mode } from "./mode";
import { ModeTape } from "./mode-tape";
import { StickerCard } from "./sticker-card";

export interface ModeCardProps {
  mode: Mode;
  /** The mode name on the tape. */
  title: string;
  /** One short line about the mode. */
  line: React.ReactNode;
  href: string;
  /** The verb on the button. */
  action: string;
  className?: string;
}

/** An entry card for one game mode: the tape, one line and a button in the mode accent. */
export function ModeCard({ mode, title, line, href, action, className }: ModeCardProps) {
  return (
    <StickerCard className={cn("h-full gap-4 py-5", className)}>
      <h2 className="m-0">
        <ModeTape mode={mode}>{title}</ModeTape>
      </h2>
      <p className="m-0 flex-1 text-lg text-pretty">{line}</p>
      <CrayonLink look="button" tone={mode} href={href} className="self-start">
        {action}
      </CrayonLink>
    </StickerCard>
  );
}
