import Link from "next/link";
import { focusOutline } from "~/shared/components/crayon/focus";
import type { Mode } from "~/shared/components/crayon/mode";
import { ModeCard } from "~/shared/components/crayon/mode-card";
import { cn } from "~/shared/lib/utils";
import { dailyLine, HOME_COPY } from "../copy";
import { HillScene } from "./hill-scene";
import { BoardArt, HouseArt, ShaftArt } from "./landmarks";

export interface HomeModesProps {
  siteName: string;
  tagline: string;
  /** The player's streak when it is known. */
  streak?: number | null;
}

const LANDMARKS: { mode: Mode; Art: typeof ShaftArt; tilt: string }[] = [
  { mode: "daily", Art: ShaftArt, tilt: "-rotate-1" },
  { mode: "multiplayer", Art: HouseArt, tilt: "rotate-1" },
  { mode: "draw", Art: BoardArt, tilt: "-rotate-[0.5deg]" },
];

/**
 * The home page: a crayon hill with one place per mode. Each landmark links to its mode and sits
 * above that mode's card. Below 700 px the landmarks go away and the hill becomes a banner.
 */
export function HomeModes({ siteName, tagline, streak = null }: HomeModesProps) {
  return (
    <main className="relative isolate flex flex-1 flex-col overflow-x-clip bg-sky-scene">
      <HillScene className="absolute inset-0 -z-10 hidden min-[700px]:block" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-8 pb-10 min-[700px]:px-6 min-[700px]:pt-10 min-[700px]:pb-16">
        <section className="flex max-w-2xl flex-col gap-2">
          <h1 className="m-0 font-heading text-5xl text-balance min-[700px]:text-6xl">
            {siteName}
          </h1>
          <p className="m-0 text-xl text-pretty">{tagline}</p>
        </section>
        <div aria-hidden="true" className="-mx-4 h-36 min-[700px]:hidden">
          <HillScene />
        </div>
        <section
          aria-label="Ways to play"
          className="grid gap-6 min-[700px]:grid-cols-3 min-[700px]:items-end min-[700px]:pt-20"
        >
          {LANDMARKS.map(({ mode, Art, tilt }) => {
            const copy = HOME_COPY[mode];
            return (
              <div key={mode} className="flex min-w-0 flex-col gap-4">
                <Link
                  href={copy.href}
                  aria-label={copy.title}
                  className={cn(
                    "mx-auto hidden w-full max-w-60 rounded-xl transition-transform duration-150 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 min-[700px]:block",
                    tilt,
                    focusOutline,
                  )}
                >
                  <Art />
                </Link>
                <ModeCard
                  mode={mode}
                  title={copy.title}
                  line={mode === "daily" ? dailyLine(streak) : copy.line}
                  href={copy.href}
                  action={copy.action}
                />
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}
