import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface User extends BaseDoc {
  name: string;
  email: string;
  passwordHash: string;
  role: "admin" | "faculty" | "student";
  phone: string | null;
  avatar: string | null;
  departmentId: number | null;
  rollNumber: string | null;
  employeeId: string | null;
  semesterId: number | null;
  isActive: boolean;
}

const schema = buildSchema<User>("users", "users", {
  name: { type: String, required: true, trim: true },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, "{PATH} must be a valid email address"],
  },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true, enum: ["admin", "faculty", "student"], default: "student" },
  phone: { type: String, default: null },
  avatar: { type: String, default: null },
  departmentId: { type: Number, default: null, validate: isInt },
  rollNumber: { type: String, default: null },
  employeeId: { type: String, default: null },
  semesterId: { type: Number, default: null, validate: isInt },
  isActive: { type: Boolean, required: true, default: true },
});
schema.index({ departmentId: 1, role: 1 });
schema.index({ role: 1, createdAt: 1 });

export const UserModel = mongoose.model<User>("User", schema);
