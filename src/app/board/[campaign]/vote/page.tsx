import type { Metadata } from "next";
import { RequestScreen, VoteDuelView } from "~/features/ad-bounties";

type Props = { params: Promise<{ campaign: string }> };

export const metadata: Metadata = {
  title: "Vote",
  description: "Two drawings, one pick. Choose the one you like more.",
  robots: { index: false },
};

export default async function VoteCampaign({ params }: Props) {
  const { campaign } = await params;
  return (
    <RequestScreen
      title="Vote"
      line="Pick the drawing you like more."
      backHref={`/board/${campaign}`}
      backLabel="Back"
    >
      <VoteDuelView campaignId={campaign} />
    </RequestScreen>
  );
}
