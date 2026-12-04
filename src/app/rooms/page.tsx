import { RoomsHome } from "~/features/ghost-rooms";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/rooms"));

export default function Rooms() {
  return <RoomsHome />;
}
