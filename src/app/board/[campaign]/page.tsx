import type { Metadata } from "next";
import { CampaignView, RequestScreen } from "~/features/ad-bounties";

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
      title="Request"
      line="What are we drawing?"
      backHref="/board"
      backLabel="All Requests"
    >
      <CampaignView campaignId={campaign} />
    </RequestScreen>
  );
}
