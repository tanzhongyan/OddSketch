import type { Metadata } from "next";
import { BOARD_COPY, CampaignView, RequestScreen } from "~/features/ad-bounties";

type Props = { params: Promise<{ campaign: string }> };

export const metadata: Metadata = {
  title: "Doodle Request",
  description: "Read the Request, then draw it or vote on the drawings.",
  robots: { index: false },
};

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
