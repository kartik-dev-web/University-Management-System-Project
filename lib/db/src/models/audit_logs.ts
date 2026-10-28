import mongoose, { Schema } from "mongoose";
import { buildSchema, isInt } from "./_base";

export interface AuditLog {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
}

// Audit entries are append-only, so there is no `updatedAt`.
const schema = buildSchema<AuditLog>(
  "audit_logs",
  "audit_logs",
  {
    userId: { type: Number, default: null, validate: isInt },
    userEmail: { type: String, default: null },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: Number, default: null, validate: isInt },
    metadata: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: null },
  },
  { updatedAt: false },
);
schema.index({ createdAt: -1 });
schema.index({ entityType: 1, entityId: 1 });

export const AuditLogModel = mongoose.model<AuditLog>("AuditLog", schema);
