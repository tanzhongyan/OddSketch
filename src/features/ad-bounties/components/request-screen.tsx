import type { ReactNode } from "react";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import { RequestsWorkspace } from "./requests-workspace";

export interface RequestScreenProps {
  title: string;
  line: ReactNode;
  backHref: string;
  backLabel: string;
  /** The Request on screen, outlined in the list of open Requests. */
  selectedId?: string;
  /** The right column: pinned winners, or the billboard slot on the board itself. */
  aside?: "pinned" | "house";
  children: ReactNode;
}

/**
 * The frame every Draw screen shares: the draw-mode header over the Requests workspace, with
 * the open Requests on the left and the billboard on the right.
 */
export function RequestScreen({
  title,
  line,
  backHref,
  backLabel,
  selectedId,
  aside = "pinned",
  children,
}: RequestScreenProps) {
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-col gap-2.5 pb-10">
      <ModeHeader mode="draw" title={title} line={line} backHref={backHref} backLabel={backLabel} />
      <div className="px-2.5 min-[700px]:px-6">
        <RequestsWorkspace selectedId={selectedId} aside={aside}>
          {children}
        </RequestsWorkspace>
      </div>
    </main>
  );
}
