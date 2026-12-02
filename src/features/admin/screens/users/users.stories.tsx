import { routeFixtures } from "@repo/shared/contract";
import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { AdminShell } from "../../components/admin-shell";
import { UserDetailView } from "./user-detail-view";
import { UsersListView } from "./users-list-view";

const sampleSummary = routeFixtures["admin.users.get"];

const meta: Meta = {
  title: "Admin/Users",
  parameters: { layout: "fullscreen" },
};
export default meta;

export const Lookup: StoryObj = {
  render: () => {
    const [q, setQ] = useState("Moody");
    return (
      <AdminShell
        userId="u-viewer"
        handle="Quiet Badger 1024"
        adminRole="staff"
        currentPath="/admin/users"
      >
        <UsersListView
          queryText={q}
          onQueryTextChange={setQ}
          onSearchSubmit={() => {}}
          rows={[
            ...routeFixtures["admin.users.lookup"].items,
            {
              id: "22222222-2222-4222-8222-222222222222",
              handle: "Soggy Biscuit 17",
              linked: false,
              provider: null,
              createdAt: "2026-11-10T09:00:00.000Z",
              banned: true,
            },
          ]}
        />
      </AdminShell>
    );
  },
};

export const PlayerDetail: StoryObj = {
  render: () => (
    <AdminShell
      userId="u-viewer"
      handle="Quiet Badger 1024"
      adminRole="staff"
      currentPath="/admin/users"
    >
      <UserDetailView
        viewerUserId="u-viewer"
        summary={sampleSummary}
        sectionPages={sampleSummary.sections}
        onLoadMoreSection={() => {}}
        onAdjustPoints={async () => true}
        onBan={() => {}}
        onUnban={() => {}}
      />
    </AdminShell>
  ),
};

export const SelfOrAdminRestricted: StoryObj = {
  render: () => (
    <AdminShell
      userId={sampleSummary.user.id}
      handle={sampleSummary.user.handle}
      adminRole="super_admin"
      currentPath="/admin/users"
    >
      <UserDetailView
        viewerUserId={sampleSummary.user.id}
        summary={{ ...sampleSummary, role: "super_admin" }}
        sectionPages={sampleSummary.sections}
        onLoadMoreSection={() => {}}
        onAdjustPoints={async () => false}
        onBan={() => {}}
        onUnban={() => {}}
      />
    </AdminShell>
  ),
};
