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
      title="Doodle Requests"
      line={
        <>
          <b className="text-foreground">Solo</b>
          <span className="max-[699px]:hidden"> · someone asked for a drawing, everyone votes</span>
        </>
      }
      backHref="/board"
      backLabel="All Requests"
      selectedId={campaign}
    >
      <CampaignView campaignId={campaign} />
    </RequestScreen>
  );
}
