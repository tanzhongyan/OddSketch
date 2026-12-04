import { BOARD_COPY, CampaignView, RequestScreen } from "~/features/ad-bounties";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

type Props = { params: Promise<{ campaign: string }> };

export const metadata = pageMetadata(routeOf("/board/[campaign]"));

export default async function Campaign({ params }: Props) {
  const { campaign } = await params;
  return (
    <RequestScreen
      title="Doodle Requests"
      line={<b className="text-foreground">Solo</b>}
      intro={BOARD_COPY.request}
      backHref="/board"
      backLabel="All Requests"
    >
      <CampaignView campaignId={campaign} />
    </RequestScreen>
  );
}
