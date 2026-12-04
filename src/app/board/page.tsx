import { connection } from "next/server";
import { BillboardView, BOARD_COPY, RequestScreen } from "~/features/ad-bounties";
import { currentFlags } from "~/features/shop/server";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/board"));

export default async function Board() {
  await connection();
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
