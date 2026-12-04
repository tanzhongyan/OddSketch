import type { Metadata } from "next";
import { connection } from "next/server";
import { BillboardView, RequestScreen } from "~/features/ad-bounties";
import { currentFlags } from "~/features/shop/server";

export const metadata: Metadata = {
  title: "Draw",
  description: "Pick a Doodle Request, draw it in 30 seconds and vote on what others drew.",
  alternates: { canonical: "/board" },
};

export default async function Board() {
  await connection();
  const supportHref = (await currentFlags()).sponsor_page ? "/sponsor" : null;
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
    >
      <BillboardView supportHref={supportHref} />
    </RequestScreen>
  );
}
