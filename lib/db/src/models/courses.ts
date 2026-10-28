import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface Course extends BaseDoc {
  name: string;
  code: string;
  credits: number;
  departmentId: number | null;
  semesterId: number | null;
  facultyId: number | null;
  description: string | null;
}

const schema = buildSchema<Course>("courses", "courses", {
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, trim: true },
  credits: { type: Number, required: true, default: 3, min: 1, validate: isInt },
  departmentId: { type: Number, default: null, validate: isInt },
  semesterId: { type: Number, default: null, validate: isInt },
  facultyId: { type: Number, default: null, validate: isInt },
  description: { type: String, default: null },
});
schema.index({ facultyId: 1 });
schema.index({ departmentId: 1 });

export const CourseModel = mongoose.model<Course>("Course", schema);
