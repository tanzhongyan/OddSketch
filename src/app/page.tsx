import type { Metadata } from "next";
import { ModeCard } from "~/shared/components/crayon/mode-card";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 min-[700px]:px-6">
      <section className="flex max-w-2xl flex-col gap-3">
        <h1 className="m-0 font-heading text-5xl text-balance min-[700px]:text-6xl">{site.name}</h1>
        <p className="m-0 text-xl text-pretty text-muted-foreground">{site.tagline}</p>
      </section>
      <section aria-label="Ways to play" className="grid gap-5 min-[700px]:grid-cols-3">
        <ModeCard
          mode="daily"
          title="Daily Dig"
          line="Seven 20-second doodles a day. The rarer the answer, the deeper you dig."
          href="/daily"
          action="Dig today"
        />
        <ModeCard
          mode="multiplayer"
          title="Ghost Rooms"
          line="Draw fast with friends and pass the pumpkin before the fuse burns out."
          href="/rooms"
          action="Find a room"
        />
        <ModeCard
          mode="draw"
          title="Draw"
          line="Answer a Doodle Request, then vote for the drawings you like most."
          href="/board"
          action="See Requests"
        />
      </section>
    </main>
  );
}
