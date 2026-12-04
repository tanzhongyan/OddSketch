import type { ReactNode } from "react";
import { ModeHeader } from "~/shared/components/crayon/mode-header";
import type { BoardIntroCopy } from "../copy";
import { AdvertiserCard } from "./advertiser-card";
import { HowItWorks } from "./how-it-works";

export interface RequestScreenProps {
  title: string;
  line: ReactNode;
  backHref: string;
  backLabel: string;
  /** The screen's headline, one line of copy and the steps behind "How it works". */
  intro: BoardIntroCopy;
  children: ReactNode;
}

/**
 * The frame every Board screen shares: the draw-mode header, one big headline with one line and a
 * collapsed "How it works", a single content column inside a 1440 px max width, and the advertiser
 * card below the main landmark.
 */
export function RequestScreen({
  title,
  line,
  backHref,
  backLabel,
  intro,
  children,
}: RequestScreenProps) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 pb-8">
        <ModeHeader
          mode="draw"
          title={title}
          line={line}
          backHref={backHref}
          backLabel={backLabel}
        />
        <div className="flex flex-col gap-4 px-3 min-[700px]:px-6 min-[1024px]:flex-row min-[1024px]:items-start min-[1024px]:justify-between min-[1024px]:gap-8">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="m-0 font-heading text-4xl leading-tight text-balance min-[700px]:text-5xl">
              {intro.headline}
            </h2>
            <p className="m-0 max-w-[52ch] text-lg text-pretty text-muted-foreground min-[700px]:text-xl">
              {intro.lead}
            </p>
          </div>
          <HowItWorks
            steps={intro.steps}
            className="min-[1024px]:w-[420px] min-[1024px]:shrink-0"
          />
        </div>
        <div className="px-3 min-[700px]:px-6">{children}</div>
      </main>
      <div className="mx-auto w-full max-w-[1440px] px-3 pb-24 min-[700px]:px-6 min-[700px]:pb-12">
        <AdvertiserCard />
      </div>
    </>
  );
}
