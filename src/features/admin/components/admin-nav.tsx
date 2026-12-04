"use client";

import type { AdminRole } from "@repo/shared/contract";
import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "~/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/shared/components/ui/dialog";
import { cn } from "~/shared/lib/utils";

export type AdminNavGroupKey = "play" | "content" | "people" | "money" | "owner";

export interface AdminNavItem {
  label: string;
  href: string;
  exact?: boolean;
  excludePrefixes?: readonly string[];
  superAdminOnly?: boolean;
}

export interface AdminNavGroup {
  key: AdminNavGroupKey;
  label: string;
  superAdminOnly?: boolean;
  items: readonly AdminNavItem[];
}

/**
 * Navigation registry for the admin console.
 * Each console ticket appends its screens here; `Owner` is hidden from Staff.
 */
const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    key: "play",
    label: "Play",
    items: [
      { label: "Overview", href: "/admin", exact: true },
      { label: "Daily schedule", href: "/admin/daily", exact: true },
      { label: "Themes", href: "/admin/daily/themes" },
      { label: "Rooms", href: "/admin/rooms" },
    ],
  },
  {
    key: "content",
    label: "Content",
    items: [
      { label: "Requests", href: "/admin/requests", excludePrefixes: ["/admin/requests/queue"] },
      { label: "Moderation queue", href: "/admin/requests/queue" },
    ],
  },
  {
    key: "people",
    label: "People",
    items: [
      { label: "Users", href: "/admin/users" },
      { label: "Feedback", href: "/admin/feedback" },
      { label: "Partners", href: "/admin/partners" },
    ],
  },
  {
    key: "money",
    label: "Money",
    items: [
      { label: "Revenue", href: "/admin/revenue" },
      { label: "Shop items", href: "/admin/shop", excludePrefixes: ["/admin/shop/power-ups"] },
      { label: "Power-ups", href: "/admin/shop/power-ups" },
    ],
  },
  {
    key: "owner",
    label: "Owner",
    superAdminOnly: true,
    items: [
      { label: "Staff", href: "/admin/staff" },
      { label: "Audit log", href: "/admin/audit" },
      { label: "Payments", href: "/admin/payments" },
      { label: "Flags", href: "/admin/flags" },
    ],
  },
];

/** Pure: filters navigation groups and items by role, dropping empty groups. */
export function visibleNavGroups(role: AdminRole): AdminNavGroup[] {
  const isSuper = role === "super_admin";
  return ADMIN_NAV_GROUPS.filter((group) => !group.superAdminOnly || isSuper)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.superAdminOnly || isSuper),
    }))
    .filter((group) => group.items.length > 0);
}

/** Pure: matches an active nav item against the current pathname. */
export function isNavItemActive(item: AdminNavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  if (
    item.excludePrefixes?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return false;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavGroupList({
  groups,
  pathname,
  onSelect,
}: {
  groups: readonly AdminNavGroup[];
  pathname: string;
  onSelect?: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col gap-1">
          <p className="m-0 px-2.5 text-xs font-bold tracking-wider text-muted-foreground uppercase">
            {group.label}
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {group.items.map((item) => {
              const active = isNavItemActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={onSelect}
                    className={cn(
                      "flex min-h-10 items-center rounded-lg border-2 px-3 py-1.5 text-sm font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-dashed",
                      active
                        ? "border-border bg-brand-purple text-brand-purple-foreground shadow-[2px_3px_0_var(--color-shadow)]"
                        : "border-transparent text-foreground hover:border-border/50 hover:bg-secondary",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Desktop left rail (>= 768px). */
export function AdminNavRail({
  adminRole,
  currentPath,
}: {
  adminRole: AdminRole;
  currentPath?: string;
}) {
  const hookPath = usePathname();
  const pathname = currentPath ?? hookPath ?? "/admin";
  const groups = visibleNavGroups(adminRole);

  return (
    <nav
      aria-label="Admin navigation"
      className="hidden w-56 shrink-0 flex-col border-r-2 border-border bg-card/90 p-4 md:flex"
    >
      <NavGroupList groups={groups} pathname={pathname} />
    </nav>
  );
}

/** Mobile menu trigger + keyboard-accessible dialog drawer (< 768px). */
export function AdminNavMenu({
  adminRole,
  currentPath,
}: {
  adminRole: AdminRole;
  currentPath?: string;
}) {
  const hookPath = usePathname();
  const pathname = currentPath ?? hookPath ?? "/admin";
  const groups = visibleNavGroups(adminRole);
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Menu"
            className="min-h-10 border-2 border-border bg-card px-3 font-bold md:hidden"
          />
        }
      >
        <Menu aria-hidden="true" className="size-4" />
        <span>Menu</span>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto border-3 border-border bg-card sm:max-w-xs">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl">Admin Console</DialogTitle>
          <DialogDescription>Jump to a console section.</DialogDescription>
        </DialogHeader>
        <nav aria-label="Admin mobile navigation" className="pt-2">
          <NavGroupList groups={groups} pathname={pathname} onSelect={() => setOpen(false)} />
        </nav>
      </DialogContent>
    </Dialog>
  );
}
