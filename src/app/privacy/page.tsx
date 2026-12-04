import { LegalPage } from "~/shared/components/legal-page";
import { SiteFooter } from "~/shared/components/site-footer";
import { site } from "~/shared/config/site";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/privacy"));

export default function PrivacyPage() {
  return (
    <>
      <LegalPage
        title="Privacy Policy"
        intro={`${site.legal.company} runs ${site.name}.`}
        sections={site.legal.privacy}
      />
      <SiteFooter />
    </>
  );
}
