import { connection } from "next/server";
import { PartnerPage } from "~/features/partners";
import { currentFlags } from "~/features/shop/server";
import { SiteFooter } from "~/shared/components/site-footer";
import { site } from "~/shared/config/site";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/partner"));

export default async function Partner() {
  await connection();
  const { partner_form: formOpen } = await currentFlags();
  return (
    <>
      <PartnerPage formOpen={formOpen} email={site.legal.contactEmail} />
      <SiteFooter />
    </>
  );
}
