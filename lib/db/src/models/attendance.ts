import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface Attendance extends BaseDoc {
  studentId: number;
  courseId: number;
  date: string;
  status: "present" | "absent" | "late";
  markedBy: number | null;
}

const schema = buildSchema<Attendance>("attendance", "attendance", {
  studentId: { type: Number, required: true, validate: isInt },
  courseId: { type: Number, required: true, validate: isInt },
  date: { type: String, required: true },
  status: { type: String, required: true, enum: ["present", "absent", "late"], default: "present" },
  markedBy: { type: Number, default: null, validate: isInt },
});
// One record per student per course per day; marking attendance twice updates it.
schema.index({ studentId: 1, courseId: 1, date: 1 }, { unique: true });
schema.index({ courseId: 1, date: 1 });

export const AttendanceModel = mongoose.model<Attendance>("Attendance", schema);
