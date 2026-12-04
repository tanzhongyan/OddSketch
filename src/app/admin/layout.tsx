import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminShell } from "~/features/admin";
import { getAdminHandle } from "~/features/admin/server";
import { requireAdmin } from "~/server/auth/admin-cookie";
import { pageMetadata } from "~/shared/seo/metadata";
import { routeOf } from "~/shared/seo/routes";

export const metadata = pageMetadata(routeOf("/admin"));

/**
 * Server gate for every `/admin` page: checks `__Host-os_admin` and resolves the role fresh.
 * Missing/invalid/expired cookie calls `notFound()`, returning the exact same 404 HTML.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const store = await cookies();
  const { userId, role } = await requireAdmin(store);
  const handle = await getAdminHandle(userId);

  return (
    <AdminShell userId={userId} handle={handle} adminRole={role}>
      {children}
    </AdminShell>
  );
}
