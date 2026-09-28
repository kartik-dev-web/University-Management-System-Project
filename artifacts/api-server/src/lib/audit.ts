import { Request } from "express";
import { db, auditLogsTable } from "@workspace/db";

export async function logAudit(
  req: Request,
  action: string,
  entityType: string,
  entityId: number | null,
  metadata?: Record<string, unknown>,
  actor?: { userId: number | null; email: string | null },
) {
  try {
    await db.insert(auditLogsTable).values({
      userId: actor ? actor.userId : req.user?.userId ?? null,
      userEmail: actor ? actor.email : req.user?.email ?? null,
      action,
      entityType,
      entityId,
      metadata: metadata ?? null,
      ipAddress: req.ip ?? null,
    });
  } catch (err) {
    req.log?.error({ err }, "Failed to write audit log");
  }
}
