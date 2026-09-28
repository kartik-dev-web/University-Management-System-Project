import { pgTable, serial, timestamp, integer, text, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const examSeatingTable = pgTable("exam_seating", {
  id: serial("id").primaryKey(),
  examId: integer("exam_id").notNull(),
  studentId: integer("student_id").notNull(),
  room: text("room").notNull(),
  seatNumber: integer("seat_number").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique().on(t.examId, t.studentId)]);

export const insertExamSeatingSchema = createInsertSchema(examSeatingTable).omit({ id: true, createdAt: true });
export type InsertExamSeating = z.infer<typeof insertExamSeatingSchema>;
export type ExamSeating = typeof examSeatingTable.$inferSelect;
