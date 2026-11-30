import type { Metadata } from "next";
import { DrawAdScreen, RequestScreen } from "~/features/ad-bounties";

type Props = { params: Promise<{ campaign: string }> };

export const metadata: Metadata = {
  title: "Draw a Request",
  description: "You get 30 seconds. Draw what the Request asks for.",
  robots: { index: false },
};

export default async function DrawCampaign({ params }: Props) {
  const { campaign } = await params;
  return (
    <RequestScreen
      title="Draw"
      line="30 seconds on the clock."
      backHref={`/board/${campaign}`}
      backLabel="Back"
    >
      <DrawAdScreen campaignId={campaign} />
    </RequestScreen>
  );
}
