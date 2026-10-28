import mongoose from "mongoose";
import { buildSchema, type BaseDoc } from "./_base";

export interface Semester extends BaseDoc {
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

const schema = buildSchema<Semester>("semesters", "semesters", {
  name: { type: String, required: true, trim: true },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  isActive: { type: Boolean, required: true, default: false },
});

export const SemesterModel = mongoose.model<Semester>("Semester", schema);
