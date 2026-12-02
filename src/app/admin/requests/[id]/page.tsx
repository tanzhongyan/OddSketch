import { RequestDetailScreen } from "~/features/admin";

export default async function AdminRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RequestDetailScreen campaignId={id} />;
}
