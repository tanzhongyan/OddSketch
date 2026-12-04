import { BillboardView, BOARD_COPY, RequestScreen } from "~/features/ad-bounties";
import { currentFlags } from "~/features/shop/server";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/board"));

/** The page is the same for everyone: it renders once a minute, and the board data loads in the browser. */
export const revalidate = 60;

export default async function Board() {
  const supportHref = (await currentFlags()).sponsor_page ? "/sponsor" : null;
  return (
    <RequestScreen
      title="Doodle Requests"
      line={<b className="text-foreground">Solo</b>}
      intro={BOARD_COPY.board}
      backHref="/"
      backLabel="All modes"
    >
      <BillboardView supportHref={supportHref} />
    </RequestScreen>
  );
}
