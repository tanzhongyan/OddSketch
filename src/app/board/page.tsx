import type { Metadata } from "next";
import { BillboardView, RequestScreen } from "~/features/ad-bounties";

export const metadata: Metadata = {
  title: "Draw",
  description: "Pick a Doodle Request, draw it in 30 seconds and vote on what others drew.",
  alternates: { canonical: "/board" },
};

export default function Board() {
  return (
    <RequestScreen
      title="Draw"
      line="Pick a Request, draw it, vote for the best."
      backHref="/"
      backLabel="Home"
    >
      <BillboardView />
    </RequestScreen>
  );
}
