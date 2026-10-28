import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface Notice extends BaseDoc {
  title: string;
  content: string;
  target: "all" | "students" | "faculty" | "department";
  departmentId: number | null;
  authorId: number;
  isPinned: boolean;
}

const schema = buildSchema<Notice>("notices", "notices", {
  title: { type: String, required: true, trim: true },
  content: { type: String, required: true },
  target: { type: String, required: true, enum: ["all", "students", "faculty", "department"], default: "all" },
  departmentId: { type: Number, default: null, validate: isInt },
  authorId: { type: Number, required: true, validate: isInt },
  isPinned: { type: Boolean, required: true, default: false },
});
schema.index({ isPinned: -1, createdAt: -1 });

export const NoticeModel = mongoose.model<Notice>("Notice", schema);
