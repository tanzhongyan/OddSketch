import type { Metadata } from "next";
import { FeedbackDialog } from "~/features/feedback";
import { LegalPage } from "~/shared/components/legal-page";
import { SiteFooter } from "~/shared/components/site-footer";
import { site } from "~/shared/config/site";

export const metadata: Metadata = {
  title: `Refunds · ${site.name}`,
  description: `The refund policy for ${site.name} subscriptions.`,
  alternates: { canonical: "/refund" },
};

export default function RefundPage() {
  return (
    <>
      <LegalPage
        title="Refund Policy"
        intro={`${site.legal.company} runs ${site.name}.`}
        sections={site.legal.refund}
      />
      <SiteFooter action={<FeedbackDialog />} />
    </>
  );
}
