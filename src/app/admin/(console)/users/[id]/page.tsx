import { UserDetailScreen } from "~/features/admin";

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UserDetailScreen userId={id} />;
}
