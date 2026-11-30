"use client";

import { useAdminQueue } from "../hooks/use-admin-queue";
import { errorCode, isLinkRequired } from "../lib/requests-port";
import { AdminAdQueue } from "./admin-ad-queue";
import { BillboardGridSkeleton } from "./billboard-grid";
import { LinkRequiredNotice } from "./link-required-notice";
import { RequestNotice } from "./request-notice";

/** The /admin body. A guest sees the link notice, a non-admin sees the server's refusal. */
export function AdminAdQueueView() {
  const queue = useAdminQueue();
  const { reports, isLoading, error } = queue;

  if (isLoading) return <BillboardGridSkeleton />;
  if (isLinkRequired(error) && error) return <LinkRequiredNotice message={error.message} />;
  if (errorCode(error) === "FORBIDDEN" && error) {
    return (
      <RequestNotice
        title="Admins only"
        message={error.message}
        back={{ href: "/", label: "Back home" }}
      />
    );
  }
  if (!reports) {
    return (
      <RequestNotice
        title="The queue did not load"
        message="Check your connection, then try again."
        onRetry={queue.refetch}
      />
    );
  }
  return (
    <>
      {error ? (
        <p role="alert" className="m-0 font-bold text-destructive">
          {error.message}
        </p>
      ) : null}
      <AdminAdQueue
        reports={reports}
        disabled={queue.isPending}
        onApprove={queue.approve}
        onReject={queue.reject}
        onHide={queue.hide}
      />
    </>
  );
}
