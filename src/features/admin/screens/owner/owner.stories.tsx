import { type AdminAction, routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { type AuditResult, AuditView } from "./audit-view";
import { FlagsView } from "./flags-view";
import { PaymentsView } from "./payments-view";
import { StaffView } from "./staff-view";

const meta: Meta = {
  title: "Admin/OwnerScreens",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const Staff: StoryObj = {
  render: () => {
    const [q, setQ] = useState("");
    return (
      <AdminShell
        userId="u-owner"
        handle="Moody Teapot 4821"
        adminRole="super_admin"
        currentPath="/admin/staff"
      >
        <StaffView
          superAdmins={routeFixtures["admin.staff.list"].superAdmins}
          staff={routeFixtures["admin.staff.list"].staff}
          lookupQuery={q}
          onLookupQueryChange={setQ}
          onLookupSubmit={() => {}}
          lookupResults={routeFixtures["admin.users.lookup"].items}
          onGrant={() => {}}
          onRevoke={() => {}}
          onResetFactor={() => {}}
        />
      </AdminShell>
    );
  },
};

export const AuditLog: StoryObj = {
  render: () => {
    const [range, setRange] = useState({ from: "2026-10-22", to: "2026-11-20" });
    const [actorId, setActorId] = useState("");
    const [action, setAction] = useState<AdminAction | "all">("all");
    const [targetId, setTargetId] = useState("");
    const [result, setResult] = useState<AuditResult | "all">("all");
    const [idFilter, setIdFilter] = useState("");
    return (
      <AdminShell
        userId="u-owner"
        handle="Moody Teapot 4821"
        adminRole="super_admin"
        currentPath="/admin/audit"
      >
        <AuditView
          from={range.from}
          to={range.to}
          today="2026-11-20"
          onRangeChange={setRange}
          actorId={actorId}
          onActorIdChange={setActorId}
          action={action}
          onActionChange={setAction}
          targetId={targetId}
          onTargetIdChange={setTargetId}
          result={result}
          onResultChange={setResult}
          idFilter={idFilter}
          onIdFilterChange={setIdFilter}
          rows={routeFixtures["admin.audit.list"].items.map((item) => ({
            ...item,
            detail: { reason: "Manual promotion for demo support", role: "staff" },
          }))}
        />
      </AdminShell>
    );
  },
};

export const PaymentIssues: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-owner"
      handle="Moody Teapot 4821"
      adminRole="super_admin"
      currentPath="/admin/payments"
    >
      <PaymentsView rows={routeFixtures["admin.payments.issues"].items} onCheckAgain={() => {}} />
    </AdminShell>
  ),
};

export const FeatureFlags: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-owner"
      handle="Moody Teapot 4821"
      adminRole="super_admin"
      currentPath="/admin/flags"
    >
      <FlagsView
        rows={[
          { name: "cosmetics_shop", value: true, safeDefault: false, source: "env_override" },
          { name: "sponsor_page", value: false, safeDefault: false, source: "default" },
        ]}
      />
    </AdminShell>
  ),
};
