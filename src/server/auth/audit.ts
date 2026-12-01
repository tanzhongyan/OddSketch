import type { AdminAction, AdminRole } from "@repo/shared/contract";
import type { Db } from "~/server/db";
import { adminAudit } from "~/server/db/schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type AuditResult = "ok" | "denied" | "error";

export interface AuditEntry {
  actorId: string | null;
  actorRole: AdminRole | null;
  action: AdminAction;
  targetType?: string | null;
  targetId?: string | null;
  detail?: Record<string, unknown>;
  result: AuditResult;
  requestId: string;
}

/** The one writer of `admin_audit`. Pass the transaction of the write it records. */
export async function recordAudit(tx: Tx | Db, entry: AuditEntry): Promise<number> {
  const [row] = await tx
    .insert(adminAudit)
    .values({
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      detail: entry.detail ?? {},
      result: entry.result,
      requestId: entry.requestId.slice(0, 64),
    })
    .returning({ id: adminAudit.id });
  return row?.id ?? 0;
}
