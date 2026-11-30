import type { ReactNode } from "react";
import { ModeHeader } from "~/shared/components/crayon/mode-header";

export interface RequestScreenProps {
  title: string;
  line: ReactNode;
  backHref: string;
  backLabel: string;
  children: ReactNode;
}

/** The frame every Draw screen shares: the draw-mode header over a centred column. */
export function RequestScreen({ title, line, backHref, backLabel, children }: RequestScreenProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-10">
      <ModeHeader mode="draw" title={title} line={line} backHref={backHref} backLabel={backLabel} />
      <div className="flex flex-col gap-5 px-3 min-[700px]:px-6">{children}</div>
    </main>
  );
}
