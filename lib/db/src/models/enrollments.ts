import mongoose from "mongoose";
import { buildSchema, isInt } from "./_base";

export interface Enrollment {
  id: number;
  studentId: number;
  courseId: number;
  createdAt: Date;
  updatedAt: Date;
}

const schema = buildSchema<Enrollment>("enrollments", "enrollments", {
  studentId: { type: Number, required: true, validate: isInt },
  courseId: { type: Number, required: true, validate: isInt },
});
schema.index({ studentId: 1, courseId: 1 }, { unique: true });
schema.index({ courseId: 1 });

export const EnrollmentModel = mongoose.model<Enrollment>("Enrollment", schema);
