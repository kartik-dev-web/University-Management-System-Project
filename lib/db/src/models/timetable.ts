import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export interface Timetable extends BaseDoc {
  courseId: number;
  facultyId: number;
  dayOfWeek: (typeof DAYS_OF_WEEK)[number];
  startTime: string;
  endTime: string;
  room: string;
}

const schema = buildSchema<Timetable>("timetable", "timetable", {
  courseId: { type: Number, required: true, validate: isInt },
  facultyId: { type: Number, required: true, validate: isInt },
  dayOfWeek: { type: String, required: true, enum: [...DAYS_OF_WEEK] },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  room: { type: String, required: true, trim: true },
});
schema.index({ dayOfWeek: 1, startTime: 1 });
schema.index({ facultyId: 1 });
schema.index({ courseId: 1 });

export const TimetableModel = mongoose.model<Timetable>("Timetable", schema);
