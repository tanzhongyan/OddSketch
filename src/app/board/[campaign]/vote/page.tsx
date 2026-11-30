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
      title="Doodle Requests"
      line={
        <>
          <b className="text-foreground">Vote</b>
          <span className="max-[699px]:hidden"> · pick the drawing you like more</span>
        </>
      }
      backHref={`/board/${campaign}`}
      backLabel="Back"
      selectedId={campaign}
    >
      <VoteDuelView campaignId={campaign} />
    </RequestScreen>
  );
}
