import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface LeaveRequest extends BaseDoc {
  userId: number;
  type: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  adminRemark: string | null;
  reviewedBy: number | null;
}

const schema = buildSchema<LeaveRequest>("leave_requests", "leave_requests", {
  userId: { type: Number, required: true, validate: isInt },
  type: { type: String, required: true, trim: true },
  fromDate: { type: String, required: true },
  toDate: { type: String, required: true },
  reason: { type: String, required: true },
  status: { type: String, required: true, enum: ["pending", "approved", "rejected"], default: "pending" },
  adminRemark: { type: String, default: null },
  reviewedBy: { type: Number, default: null, validate: isInt },
});
schema.index({ userId: 1 });
schema.index({ status: 1, createdAt: -1 });

export const LeaveRequestModel = mongoose.model<LeaveRequest>("LeaveRequest", schema);
