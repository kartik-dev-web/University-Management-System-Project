import mongoose from "mongoose";
import { buildSchema, isInt, isPositive, type BaseDoc } from "./_base";

export interface Mark extends BaseDoc {
  studentId: number;
  courseId: number;
  examType: "midterm" | "internal" | "assignment" | "final";
  marksObtained: number;
  maxMarks: number;
  grade: string | null;
  remarks: string | null;
}

const schema = buildSchema<Mark>("marks", "marks", {
  studentId: { type: Number, required: true, validate: isInt },
  courseId: { type: Number, required: true, validate: isInt },
  examType: { type: String, required: true, enum: ["midterm", "internal", "assignment", "final"] },
  marksObtained: { type: Number, required: true, min: 0 },
  maxMarks: { type: Number, required: true, validate: isPositive },
  grade: { type: String, default: null },
  remarks: { type: String, default: null },
});
schema.index({ studentId: 1, courseId: 1 });
schema.index({ courseId: 1 });

export const MarkModel = mongoose.model<Mark>("Mark", schema);
