import type { ReactNode } from "react";
import { ModeHeader } from "~/shared/components/crayon/mode-header";

export interface RequestScreenProps {
  title: string;
  line: ReactNode;
  backHref: string;
  backLabel: string;
  /** Optional legacy prop kept until subpage tickets F4 and F5 remove it. */
  selectedId?: string;
  children: ReactNode;
}

/**
 * The frame every Draw screen shares: the draw-mode header over a single content column inside a
 * 1440 px max width.
 */
export function RequestScreen({ title, line, backHref, backLabel, children }: RequestScreenProps) {
  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 pb-24 min-[700px]:pb-12">
      <ModeHeader mode="draw" title={title} line={line} backHref={backHref} backLabel={backLabel} />
      <div className="px-3 min-[700px]:px-6">{children}</div>
    </main>
  );
}
