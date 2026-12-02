import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { Button } from "~/shared/components/ui/button";
import { AdminShell } from "./admin-shell";
import { AuditToastCard } from "./audit-toast";
import { ConfirmDialog } from "./confirm-dialog";
import { DataTable } from "./data-table";
import { DateRangeField } from "./date-range-field";

const meta: Meta = {
  title: "Admin/ShellAndPrimitives",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const StaffShell: StoryObj = {
  render: () => (
    <AdminShell userId="u-staff" handle="Quiet Badger 1024" adminRole="staff" currentPath="/admin">
      <h1 className="m-0 font-heading text-4xl">Staff console view</h1>
      <p className="m-0 text-muted-foreground">Owner links are hidden for staff.</p>
    </AdminShell>
  ),
};

export const SuperAdminShell: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-super"
      handle="Moody Teapot 4821"
      adminRole="super_admin"
      currentPath="/admin"
    >
      <h1 className="m-0 font-heading text-4xl">Super admin console view</h1>
      <p className="m-0 text-muted-foreground">Shows the Super admin badge and Owner group.</p>
    </AdminShell>
  ),
};

export const PrimitivesShowcase: StoryObj = {
  render: () => {
    const [range, setRange] = useState({ from: "2026-10-22", to: "2026-11-20" });
    const [dialogOpen, setDialogOpen] = useState(false);

    return (
      <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
        <h1 className="m-0 font-heading text-4xl">Console primitives</h1>
        <DateRangeField from={range.from} to={range.to} today="2026-11-20" onChange={setRange} />
        <DataTable
          columns={[
            { key: "name", header: "Item", cell: (r) => r.name },
            { key: "count", header: "Count", align: "right", cell: (r) => r.count },
          ]}
          rows={[
            { id: "1", name: "Big Spoon", count: 12 },
            { id: "2", name: "Chonk Digger", count: 4 },
          ]}
          rowKey={(r) => r.id}
          emptyTitle="No rows"
          emptyDescription="Rows appear here."
          hasMore
          onLoadMore={() => {}}
        />
        <div className="flex flex-wrap items-center gap-4">
          <Button
            type="button"
            variant="destructive"
            onClick={() => setDialogOpen(true)}
            className="min-h-10 border-2 border-border font-bold"
          >
            Open confirm dialog
          </Button>
          <AuditToastCard
            title="Adjusted points by +50"
            description="New balance: 470 points"
            auditId={42}
          />
        </div>
        <ConfirmDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          title="Close room"
          targetName="Creaky Attic (ABCD)"
          description="Ends the room immediately and records no match results."
          confirmLabel="Close room"
          requireReason
          onConfirm={() => setDialogOpen(false)}
        />
      </main>
    );
  },
};
