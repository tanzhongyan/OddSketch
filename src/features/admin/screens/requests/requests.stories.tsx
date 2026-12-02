import { routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { RequestDetailView } from "./request-detail-view";
import { RequestForm } from "./request-form";
import { defaultRequestFormValues, type RequestStatus } from "./request-helpers";
import { RequestsListView } from "./requests-list-view";

const meta: Meta = {
  title: "Admin/Requests",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const List: StoryObj = {
  render: () => {
    const [status, setStatus] = useState<RequestStatus | "all">("all");
    return (
      <AdminShell
        userId="u-1"
        handle="Moody Teapot 4821"
        adminRole="staff"
        currentPath="/admin/requests"
      >
        <RequestsListView
          statusFilter={status}
          onStatusChange={setStatus}
          rows={routeFixtures["admin.requests.list"].items}
        />
      </AdminShell>
    );
  },
};

export const CreateForm: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-1"
      handle="Moody Teapot 4821"
      adminRole="staff"
      currentPath="/admin/requests/new"
    >
      <h1 className="m-0 font-heading text-4xl">New Doodle Request</h1>
      <RequestForm
        mode="create"
        initialValues={defaultRequestFormValues(new Date("2026-11-20T12:00:00.000Z"))}
        serverErrors={{ referenceImage: "That picture was flagged by moderation" }}
        onSubmit={() => {}}
      />
    </AdminShell>
  ),
};

export const DetailVoting: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-1"
      handle="Moody Teapot 4821"
      adminRole="staff"
      currentPath="/admin/requests"
    >
      <RequestDetailView
        detail={routeFixtures["admin.requests.get"]}
        onAdvance={() => {}}
        onUpdateDraft={() => {}}
      />
    </AdminShell>
  ),
};
