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
      title="Doodle Requests"
      line={
        <>
          <b className="text-foreground">Solo</b>
          <span className="max-[699px]:hidden"> · someone asked for a drawing, everyone votes</span>
        </>
      }
      backHref="/"
      backLabel="All modes"
      aside="house"
    >
      <BillboardView />
    </RequestScreen>
  );
}
