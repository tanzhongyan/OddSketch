"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { StickerCard } from "~/shared/components/crayon/sticker-card";

export interface AuditToastOptions {
  title: string;
  description?: string;
  auditId?: number | null;
}

export function auditLinkHref(auditId?: number | null): string {
  return auditId && auditId > 0 ? `/admin/audit?id=${auditId}` : "/admin/audit";
}

/** Shows a toast confirming a console write with a link to its Admin_Audit entry. */
export function showAuditToast({ title, description, auditId }: AuditToastOptions) {
  const href = auditLinkHref(auditId);
  toast.custom(
    () => <AuditToastCard title={title} description={description} auditId={auditId} href={href} />,
    { duration: 6000 },
  );
}

/** Presentational audit toast card (also rendered directly in Storybook). */
export function AuditToastCard({
  title,
  description,
  auditId,
  href,
}: AuditToastOptions & { href?: string }) {
  const target = href ?? auditLinkHref(auditId);
  return (
    <StickerCard
      role="status"
      aria-live="polite"
      className="max-w-sm gap-2 py-3 shadow-[3px_4px_0_var(--color-shadow)]"
    >
      <div className="flex items-start gap-2.5">
        <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="m-0 text-sm font-bold text-foreground">{title}</p>
          {description ? <p className="m-0 text-xs text-muted-foreground">{description}</p> : null}
          <Link
            href={target}
            className="w-fit text-xs font-bold text-brand-purple-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {auditId && auditId > 0 ? `View audit row #${auditId}` : "View audit log"}
          </Link>
        </div>
      </div>
    </StickerCard>
  );
}
