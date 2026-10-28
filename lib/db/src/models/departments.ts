import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface Department extends BaseDoc {
  name: string;
  code: string;
  description: string | null;
  headId: number | null;
}

const schema = buildSchema<Department>("departments", "departments", {
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, trim: true },
  description: { type: String, default: null },
  headId: { type: Number, default: null, validate: isInt },
});

export const DepartmentModel = mongoose.model<Department>("Department", schema);
