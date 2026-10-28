import mongoose from "mongoose";
import { buildSchema, isInt, isPositive, type BaseDoc } from "./_base";

export interface Exam extends BaseDoc {
  courseId: number;
  semesterId: number | null;
  examType: "midterm" | "internal" | "assignment" | "final";
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  maxMarks: number;
}

const schema = buildSchema<Exam>("exams", "exams", {
  courseId: { type: Number, required: true, validate: isInt },
  semesterId: { type: Number, default: null, validate: isInt },
  examType: { type: String, required: true, enum: ["midterm", "internal", "assignment", "final"] },
  examDate: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  room: { type: String, required: true, trim: true },
  maxMarks: { type: Number, required: true, default: 100, validate: isPositive },
});
schema.index({ courseId: 1, examDate: 1 });
schema.index({ examDate: 1, startTime: 1, room: 1 });

export const ExamModel = mongoose.model<Exam>("Exam", schema);
