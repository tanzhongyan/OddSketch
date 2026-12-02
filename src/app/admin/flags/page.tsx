import { cookies } from "next/headers";
import { FlagsScreen } from "~/features/admin";
import { requireSuperAdmin } from "~/server/auth/admin-cookie";

export default async function AdminFlagsPage() {
  await requireSuperAdmin(await cookies());
  return <FlagsScreen />;
}
