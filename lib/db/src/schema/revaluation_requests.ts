import { pgTable, text, serial, timestamp, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const revaluationRequestsTable = pgTable("revaluation_requests", {
  id: serial("id").primaryKey(),
  markId: integer("mark_id").notNull(),
  studentId: integer("student_id").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("pending"),
  originalMarks: real("original_marks").notNull(),
  updatedMarks: real("updated_marks"),
  adminRemark: text("admin_remark"),
  reviewedBy: integer("reviewed_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertRevaluationRequestSchema = createInsertSchema(revaluationRequestsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertRevaluationRequest = z.infer<typeof insertRevaluationRequestSchema>;
export type RevaluationRequest = typeof revaluationRequestsTable.$inferSelect;
