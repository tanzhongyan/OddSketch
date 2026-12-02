import { cookies } from "next/headers";
import { StaffScreen } from "~/features/admin";
import { requireSuperAdmin } from "~/server/auth/admin-cookie";

export default async function AdminStaffPage() {
  await requireSuperAdmin(await cookies());
  return <StaffScreen />;
}
