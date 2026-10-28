import mongoose from "mongoose";
import { buildSchema, isInt } from "./_base";

export interface ExamSeating {
  id: number;
  examId: number;
  studentId: number;
  room: string;
  seatNumber: number;
  createdAt: Date;
  updatedAt: Date;
}

const schema = buildSchema<ExamSeating>("exam_seating", "exam_seating", {
  examId: { type: Number, required: true, validate: isInt },
  studentId: { type: Number, required: true, validate: isInt },
  room: { type: String, required: true, trim: true },
  seatNumber: { type: Number, required: true, min: 1, validate: isInt },
});
schema.index({ examId: 1, studentId: 1 }, { unique: true });

export const ExamSeatingModel = mongoose.model<ExamSeating>("ExamSeating", schema);
