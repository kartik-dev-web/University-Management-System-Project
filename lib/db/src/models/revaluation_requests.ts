import mongoose from "mongoose";
import { buildSchema, isInt, type BaseDoc } from "./_base";

export interface RevaluationRequest extends BaseDoc {
  markId: number;
  studentId: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  originalMarks: number;
  updatedMarks: number | null;
  adminRemark: string | null;
  reviewedBy: number | null;
}

const schema = buildSchema<RevaluationRequest>("revaluation_requests", "revaluation_requests", {
  markId: { type: Number, required: true, validate: isInt },
  studentId: { type: Number, required: true, validate: isInt },
  reason: { type: String, required: true },
  status: { type: String, required: true, enum: ["pending", "approved", "rejected"], default: "pending" },
  originalMarks: { type: Number, required: true, min: 0 },
  updatedMarks: { type: Number, default: null, min: 0 },
  adminRemark: { type: String, default: null },
  reviewedBy: { type: Number, default: null, validate: isInt },
});
schema.index({ studentId: 1 });
schema.index({ markId: 1 });

export const RevaluationRequestModel =
  mongoose.model<RevaluationRequest>("RevaluationRequest", schema);
