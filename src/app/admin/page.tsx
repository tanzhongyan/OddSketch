import type { Metadata } from "next";
import { AdminAdQueueView, RequestScreen } from "~/features/ad-bounties";

export const metadata: Metadata = {
  title: "Moderation",
  robots: { index: false, follow: false },
};

export default function Admin() {
  return (
    <RequestScreen
      title="Admin"
      line="Review new and reported drawings."
      backHref="/"
      backLabel="Home"
    >
      <AdminAdQueueView />
    </RequestScreen>
  );
}
