import { LegalPage } from "~/shared/components/legal-page";
import { SiteFooter } from "~/shared/components/site-footer";
import { site } from "~/shared/config/site";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/refund"));

export default function RefundPage() {
  return (
    <>
      <LegalPage
        title="Refund Policy"
        intro={`${site.legal.company} runs ${site.name}.`}
        sections={site.legal.refund}
      />
      <SiteFooter />
    </>
  );
}
