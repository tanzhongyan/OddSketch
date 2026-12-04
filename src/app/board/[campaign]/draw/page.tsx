import type { Metadata } from "next";
import { BOARD_COPY, DrawAdScreen, RequestScreen } from "~/features/ad-bounties";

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
