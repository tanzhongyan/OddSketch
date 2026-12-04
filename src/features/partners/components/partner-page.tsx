import { Check, Mail, PenLine } from "lucide-react";
import { CrayonLink } from "~/shared/components/crayon/crayon-link";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { PARTNER_COPY } from "../copy";
import { PartnerForm } from "./partner-form";

export interface PartnerPageProps {
  /** The `partner_form` flag. Off shows the email address instead of the form. */
  formOpen: boolean;
  email: string;
}

function PartnerEmail({ email }: { email: string }) {
  const href = `mailto:${email}?subject=${encodeURIComponent(PARTNER_COPY.closed.subject)}`;
  return (
    <StickerCard className="gap-3 py-6 min-[700px]:px-6">
      <h3 className="m-0 font-heading text-3xl leading-tight">{PARTNER_COPY.closed.title}</h3>
      <p className="m-0 max-w-prose text-lg text-pretty">{PARTNER_COPY.closed.body}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CrayonLink look="button" tone="draw" href={href}>
          <Mail aria-hidden="true" className="size-5" />
          {PARTNER_COPY.closed.action}
        </CrayonLink>
        <span className="text-base font-bold">{email}</span>
      </div>
    </StickerCard>
  );
}

/** The `/partner` page for brands: the offer, examples, the steps and the application form. */
export function PartnerPage({ formOpen, email }: PartnerPageProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 pt-8 pb-24 min-[700px]:px-6 min-[700px]:pt-12 min-[700px]:pb-14">
      <header className="flex flex-col gap-4">
        <h1 className="m-0 font-heading text-[44px] leading-none text-balance min-[700px]:text-6xl">
          {PARTNER_COPY.headline}
        </h1>
        <p className="m-0 max-w-[60ch] text-xl text-pretty text-muted-foreground">
          {PARTNER_COPY.line}
        </p>
        <CrayonLink look="button" tone="draw" href="#apply" className="self-start">
          {PARTNER_COPY.apply}
        </CrayonLink>
      </header>

      <div className="grid gap-6 min-[900px]:grid-cols-2">
        <section aria-labelledby="partner-gets" className="flex flex-col gap-3">
          <h2 id="partner-gets" className="m-0 font-heading text-3xl">
            {PARTNER_COPY.gets.title}
          </h2>
          <StickerCard className="gap-3 py-5">
            <ul className="m-0 flex list-none flex-col gap-3 p-0 text-lg">
              {PARTNER_COPY.gets.points.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <Check aria-hidden="true" className="mt-1 size-5 shrink-0 text-success" />
                  {point}
                </li>
              ))}
            </ul>
          </StickerCard>
        </section>

        <section aria-labelledby="partner-examples" className="flex flex-col gap-3">
          <h2 id="partner-examples" className="m-0 font-heading text-3xl">
            {PARTNER_COPY.examples.title}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {PARTNER_COPY.examples.items.map((example, index) => (
              <li key={example}>
                <StickerCard
                  variant={index % 2 === 0 ? "panel" : "sticker"}
                  className="flex-row items-center gap-3 py-3"
                >
                  <PenLine aria-hidden="true" className="size-6 shrink-0 text-brand-purple-ink" />
                  <span className="font-heading text-2xl leading-tight">“{example}”</span>
                </StickerCard>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="partner-how" className="flex flex-col gap-3">
        <h2 id="partner-how" className="m-0 font-heading text-3xl">
          {PARTNER_COPY.how.title}
        </h2>
        <ol className="m-0 grid list-none gap-4 p-0 min-[700px]:grid-cols-3">
          {PARTNER_COPY.how.steps.map((step, index) => (
            <li key={step.title}>
              <StickerCard className="h-full gap-2 py-5">
                <span
                  aria-hidden="true"
                  className="flex size-10 items-center justify-center rounded-full border-3 border-border bg-mode-draw font-heading text-2xl text-mode-draw-ink"
                >
                  {index + 1}
                </span>
                <h3 className="m-0 text-xl font-bold">
                  <span className="sr-only">Step {index + 1}: </span>
                  {step.title}
                </h3>
                <p className="m-0 text-base text-pretty">{step.body}</p>
              </StickerCard>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="apply"
        aria-labelledby="partner-apply"
        className="flex scroll-mt-4 flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <h2 id="partner-apply" className="m-0 font-heading text-3xl">
            {PARTNER_COPY.form.title}
          </h2>
          {formOpen ? (
            <p className="m-0 text-base text-muted-foreground">{PARTNER_COPY.form.lead}</p>
          ) : null}
        </div>
        {formOpen ? <PartnerForm /> : <PartnerEmail email={email} />}
      </section>
    </main>
  );
}
