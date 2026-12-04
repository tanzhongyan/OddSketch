import { LiveHomeModes } from "~/features/home-hill";
import { JsonLd, organizationLd, videoGameLd, websiteLd } from "~/shared/seo/json-ld";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/"));

export default function Home() {
  return (
    <>
      <JsonLd data={[websiteLd(), videoGameLd(), organizationLd()]} />
      <LiveHomeModes />
    </>
  );
}
