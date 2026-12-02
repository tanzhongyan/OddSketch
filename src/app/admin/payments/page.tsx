import { cookies } from "next/headers";
import { PaymentsScreen } from "~/features/admin";
import { requireSuperAdmin } from "~/server/auth/admin-cookie";

export default async function AdminPaymentsPage() {
  await requireSuperAdmin(await cookies());
  return <PaymentsScreen />;
}
