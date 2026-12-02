"use client";

import type { AdminRole } from "@repo/shared/contract";
import { LogOut, Shield } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { clearAdminReloadAttempt } from "../hooks/use-admin-gate";
import { AdminNavMenu, AdminNavRail } from "./admin-nav";

export interface AdminViewerContextValue {
  userId: string;
  handle: string;
  role: AdminRole;
  isSuperAdmin: boolean;
}

const AdminViewerContext = createContext<AdminViewerContextValue>({
  userId: "",
  handle: "Staff",
  role: "staff",
  isSuperAdmin: false,
});

/** Reads the authenticated admin viewer's role, handle, and user id inside the console. */
export function useAdminViewer(): AdminViewerContextValue {
  return useContext(AdminViewerContext);
}

export interface AdminShellProps {
  userId: string;
  handle: string;
  adminRole: AdminRole;
  currentPath?: string;
  onLeave?: () => Promise<void> | void;
  children: ReactNode;
}

/**
 * Shared chrome for every `/admin` screen: header (mobile menu, viewer handle, role badge,
 * "Leave console" button), desktop navigation rail, and 1200 px main column.
 */
export function AdminShell({
  userId,
  handle,
  adminRole,
  currentPath,
  onLeave,
  children,
}: AdminShellProps) {
  const [leaving, setLeaving] = useState(false);
  const isSuperAdmin = adminRole === "super_admin";

  useEffect(() => {
    clearAdminReloadAttempt();
  }, []);

  const handleLeave = async () => {
    setLeaving(true);
    try {
      if (onLeave) {
        await onLeave();
        return;
      }
      await fetch("/api/admin/session", {
        method: "DELETE",
        credentials: "same-origin",
      });
      window.location.assign("/");
    } finally {
      setLeaving(false);
    }
  };

  return (
    <AdminViewerContext.Provider value={{ userId, handle, role: adminRole, isSuperAdmin }}>
      <div className="flex min-h-[calc(100vh-4rem)] flex-1 flex-col bg-background text-foreground">
        <section
          aria-label="Console bar"
          className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border bg-card px-4 py-3 md:px-6"
        >
          <div className="flex items-center gap-3">
            <AdminNavMenu adminRole={adminRole} currentPath={currentPath} />
            <div className="flex items-center gap-2">
              <Shield aria-hidden="true" className="size-5 text-brand-purple-ink" />
              <span className="font-heading text-2xl leading-none">Console</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-sm font-bold text-foreground">{handle}</span>
            <Badge
              variant={isSuperAdmin ? "default" : "secondary"}
              className="border border-border px-2.5 py-0.5 text-xs font-bold"
            >
              {isSuperAdmin ? "Super admin" : "Staff"}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={leaving}
              onClick={() => void handleLeave()}
              className="min-h-10 border-2 border-border bg-card px-3 font-bold"
            >
              <LogOut aria-hidden="true" className="size-4" />
              <span>{leaving ? "Leaving..." : "Leave console"}</span>
            </Button>
          </div>
        </section>

        <div className="flex flex-1 flex-col md:flex-row">
          <AdminNavRail adminRole={adminRole} currentPath={currentPath} />
          <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">{children}</div>
          </main>
        </div>
      </div>
    </AdminViewerContext.Provider>
  );
}
