import { cookies } from "next/headers";
import { Suspense } from "react";
import { AuditScreen } from "~/features/admin";
import { requireSuperAdmin } from "~/server/auth/admin-cookie";
import { Skeleton } from "~/shared/components/ui/skeleton";

export default async function AdminAuditPage() {
  await requireSuperAdmin(await cookies());
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
      <AuditScreen />
    </Suspense>
  );
}
