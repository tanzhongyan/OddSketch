import { BOARD_COPY, DrawAdScreen, RequestScreen } from "~/features/ad-bounties";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

type Props = { params: Promise<{ campaign: string }> };

export const metadata = pageMetadata(routeOf("/board/[campaign]/draw"));

export default async function DrawCampaign({ params }: Props) {
  const { campaign } = await params;
  return (
    <RequestScreen
      title="Doodle Requests"
      line={<b className="text-foreground">Draw it</b>}
      intro={BOARD_COPY.draw}
      backHref={`/board/${campaign}`}
      backLabel="Back"
    >
      <DrawAdScreen campaignId={campaign} />
    </RequestScreen>
  );
}
