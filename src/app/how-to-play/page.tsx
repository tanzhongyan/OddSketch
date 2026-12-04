import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { SiteFooter } from "~/shared/components/site-footer";
import { site } from "~/shared/config/site";
import { faqItems } from "~/shared/seo/faq";
import { faqLd, JsonLd } from "~/shared/seo/json-ld";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/how-to-play"));

const modes = [
  { href: "/daily", label: "Play the Daily Dig", tone: "daily" },
  { href: "/rooms", label: "Open a Ghost Room", tone: "multiplayer" },
  { href: "/board", label: "Draw a Request", tone: "draw" },
] as const;

export default function HowToPlay() {
  return (
    <>
      <JsonLd data={faqLd(faqItems)} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 min-[700px]:py-14">
        <header className="flex flex-col gap-3">
          <h1 className="m-0 font-heading text-[44px] leading-none">How to play</h1>
          <p className="m-0 max-w-prose text-lg text-pretty text-muted-foreground">
            {site.tagline}
          </p>
        </header>
        <section aria-labelledby="faq-heading" className="flex flex-col gap-4">
          <h2 id="faq-heading" className="m-0 font-heading text-3xl">
            Questions players ask
          </h2>
          {faqItems.map((item) => (
            <StickerCard key={item.question} className="gap-2 py-4">
              <h3 className="m-0 text-lg font-bold text-pretty">{item.question}</h3>
              <p className="m-0 leading-7 text-pretty">{item.answer}</p>
            </StickerCard>
          ))}
        </section>
        <nav aria-label="Start playing" className="flex flex-wrap gap-3">
          {modes.map((mode) => (
            <CrayonLink key={mode.href} href={mode.href} look="button" tone={mode.tone}>
              {mode.label}
            </CrayonLink>
          ))}
        </nav>
      </main>
      <SiteFooter />
    </>
  );
}
