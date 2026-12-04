import { LegalPage } from "~/shared/components/legal-page";
import { SiteFooter } from "~/shared/components/site-footer";
import { site } from "~/shared/config/site";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/terms"));

export default function TermsPage() {
  return (
    <>
      <LegalPage
        title="Terms of Service"
        intro={`${site.legal.company} runs ${site.name}.`}
        sections={site.legal.terms}
      />
      <SiteFooter />
    </>
  );
}
