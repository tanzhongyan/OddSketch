import { BOARD_COPY, RequestScreen, VoteDuelView } from "~/features/ad-bounties";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

type Props = { params: Promise<{ campaign: string }> };

export const metadata = pageMetadata(routeOf("/board/[campaign]/vote"));

export default async function VoteCampaign({ params }: Props) {
  const { campaign } = await params;
  return (
    <RequestScreen
      title="Doodle Requests"
      line={<b className="text-foreground">Vote</b>}
      intro={BOARD_COPY.vote}
      backHref={`/board/${campaign}`}
      backLabel="Back"
    >
      <VoteDuelView campaignId={campaign} />
    </RequestScreen>
  );
}
