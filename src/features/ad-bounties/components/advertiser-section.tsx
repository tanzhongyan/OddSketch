import { Check, Mail } from "lucide-react";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { ADVERTISER_COPY } from "../copy";

/** The `/sponsor#advertise` section: what an advertiser gets and one button that emails `email`. */
export function AdvertiserSection({ email }: { email: string }) {
  const href = `mailto:${email}?subject=${encodeURIComponent(ADVERTISER_COPY.subject)}`;
  return (
    <section
      id="advertise"
      aria-labelledby="advertise-heading"
      className="mx-auto w-full max-w-5xl scroll-mt-4 px-3 pb-24 min-[700px]:px-6 min-[700px]:pb-12"
    >
      <StickerCard className="flex flex-col gap-4 p-5 min-[700px]:p-6">
        <h2
          id="advertise-heading"
          className="m-0 font-heading text-4xl leading-tight text-balance min-[700px]:text-5xl"
        >
          {ADVERTISER_COPY.title}
        </h2>
        <p className="m-0 max-w-prose text-lg text-pretty text-muted-foreground">
          {ADVERTISER_COPY.line}
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-base">
          {ADVERTISER_COPY.points.map((point) => (
            <li key={point} className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
              {point}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <CrayonLink look="button" tone="primary" size="lg" href={href}>
            <Mail aria-hidden="true" className="size-5" />
            {ADVERTISER_COPY.action}
          </CrayonLink>
          <span className="text-base text-muted-foreground">{email}</span>
        </div>
      </StickerCard>
    </section>
  );
}
